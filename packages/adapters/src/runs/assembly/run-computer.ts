import type { AdapterContext, ComputerRef } from "@rakazo/adapter-kit";
import {
  COMPUTER_DAMAGED_ERROR,
  COMPUTER_PROVIDER_UNAVAILABLE_ERROR,
  COMPUTER_RATE_LIMIT_ERROR,
  COMPUTER_RECOVERY_REQUIRED_ERROR,
  COMPUTER_START_FAILED_ERROR,
  COMPUTER_UNRESPONSIVE_ERROR,
  isComputerAllowanceUsed,
} from "@rakazo/contracts";
import type { PrismaClient } from "@rakazo/db";
import { bestEffort, getLogger } from "@rakazo/logging";
import type { ComputerExecutionLease } from "../../computers/computer-lifecycle.js";
import {
  ComputerRecoveryRequiredError,
  hasWaitingForegroundComputerRun,
  isForegroundComputerTrigger,
  screenLeaseIdForRun,
  waitForRunComputerLease,
  yieldComputerExecutionLease,
} from "../../computers/computer-lifecycle.js";
import { isSandboxDamagedError } from "../../computers/sandbox/sandbox-errors.js";

const COMPUTER_RUN_ERRORS = new Set([
  COMPUTER_RATE_LIMIT_ERROR,
  COMPUTER_PROVIDER_UNAVAILABLE_ERROR,
  COMPUTER_UNRESPONSIVE_ERROR,
  COMPUTER_START_FAILED_ERROR,
]);

/** The computer cannot be used until its owner recovers it, so trying again cannot help. */
export function computerNeedsRecovery(error: unknown): boolean {
  if (error instanceof ComputerRecoveryRequiredError || isSandboxDamagedError(error)) return true;
  return error instanceof AggregateError && error.errors.some(computerNeedsRecovery);
}

/** What a run says when its computer failed, so the failure is never taken for the model's. */
export function computerRunError(error: unknown): string {
  if (error instanceof ComputerRecoveryRequiredError) return COMPUTER_RECOVERY_REQUIRED_ERROR;
  if (computerNeedsRecovery(error)) return COMPUTER_DAMAGED_ERROR;
  const message = error instanceof Error ? error.message : "";
  return COMPUTER_RUN_ERRORS.has(message) || isComputerAllowanceUsed(message)
    ? message
    : COMPUTER_START_FAILED_ERROR;
}

/** The run's computer failed to start; setup tries again, under the computer's own message. */
export class RunComputerFailedError extends Error {
  constructor(readonly computerError: unknown) {
    super(computerRunError(computerError), { cause: computerError });
    this.name = "RunComputerFailedError";
  }
}

/**
 * A run's computer, started the first time a tool needs it.
 *
 * Remote computers bill while they run, so a run that never touches its computer must not
 * create or resume one. A failed start is kept: every later use rethrows it as a setup failure.
 */
export function lazyRunComputer(start: () => Promise<ComputerRef>, onFailure?: () => void) {
  let started: Promise<ComputerRef> | undefined;
  let ready: ComputerRef | undefined;
  let failed = false;
  let failure: unknown;
  return {
    get(): Promise<ComputerRef> {
      started ??= start().then(
        (computer) => {
          ready = computer;
          return computer;
        },
        (error: unknown) => {
          failed = true;
          failure = error;
          onFailure?.();
          throw error;
        },
      );
      return started;
    },
    /** The computer if a tool already started it. */
    get ready(): ComputerRef | undefined {
      return ready;
    },
    throwIfFailed(): void {
      if (failed) throw failure;
    },
  };
}

/**
 * Manages a run's computer execution lease so background runs (helpers, routines) yield between
 * tool calls when a foreground chat run is waiting for the same computer, then re-acquire cleanly.
 */
export function createRunComputerLeaseController(input: {
  prisma: PrismaClient;
  computerId: string;
  botId: string;
  runId: string;
  trigger: string;
  workerId: string;
  fence: number;
  lease: { valid: boolean; completed: boolean };
  getLease: () => ComputerExecutionLease | null;
  setLease: (lease: ComputerExecutionLease | null) => void;
  context: AdapterContext;
}) {
  let leaseWait: Promise<void> | undefined;
  let leaseYielded = false;
  let activeTools = 0;
  let yieldInFlight: Promise<void> | undefined;

  const ensureLease = async (): Promise<void> => {
    if (input.getLease()) {
      leaseYielded = false;
      return;
    }
    leaseWait ??= waitForRunComputerLease(
      input.prisma,
      {
        computerId: input.computerId,
        botId: input.botId,
        runId: input.runId,
        workerId: input.workerId,
        runFence: input.fence,
      },
      input.context.signal,
    )
      .then((lease) => {
        input.setLease(lease);
        leaseYielded = false;
        input.context.screenLeaseId = screenLeaseIdForRun(lease, input.runId, input.fence);
      })
      .finally(() => {
        leaseWait = undefined;
      });
    await leaseWait;
  };

  const yieldIfWaiting = async (canYield: () => boolean): Promise<void> => {
    if (
      activeTools > 0 ||
      !input.getLease() ||
      !input.lease.valid ||
      input.lease.completed ||
      !canYield()
    ) {
      return;
    }
    yieldInFlight ??= bestEffort(
      "yield computer execution lease",
      (async () => {
        const waiting = await hasWaitingForegroundComputerRun(input.prisma, {
          computerId: input.computerId,
          botId: input.botId,
          runId: input.runId,
        });
        const releasing = input.getLease();
        if (
          !waiting ||
          activeTools > 0 ||
          !releasing ||
          !input.lease.valid ||
          input.lease.completed ||
          !canYield()
        ) {
          return;
        }
        leaseYielded = true;
        input.setLease(null);
        try {
          await yieldComputerExecutionLease(input.prisma, releasing, {
            runId: input.runId,
            trigger: input.trigger,
            workerId: input.workerId,
            runFence: input.fence,
          });
        } catch (error) {
          input.setLease(releasing);
          leaseYielded = false;
          throw error;
        }
        getLogger().info("computer.lease_yielded", {
          "run.id": input.runId,
          "computer.id": input.computerId,
          trigger: input.trigger,
        });
      })(),
    )
      .then(() => undefined)
      .finally(() => {
        yieldInFlight = undefined;
      });
    await yieldInFlight;
  };

  const withToolYield = async <T>(canYield: () => boolean, work: () => Promise<T>): Promise<T> => {
    if (!isForegroundComputerTrigger(input.trigger)) {
      await yieldIfWaiting(canYield);
    }
    activeTools += 1;
    try {
      return await work();
    } finally {
      activeTools -= 1;
      if (!isForegroundComputerTrigger(input.trigger) && activeTools === 0) {
        await yieldIfWaiting(canYield);
      }
    }
  };

  return {
    ensureLease,
    reacquireIfYielded: () => (leaseYielded ? ensureLease() : Promise.resolve()),
    withToolYield,
  };
}
