import type { ConnectorTool } from "@rakazo/adapter-kit";
import {
  BOT_MEMORY_MAX_BYTES,
  BotSecretName,
  botSecretDestinationSchema,
  GenerateSecretInput,
  LOGIN_FIELD_LIMIT,
  MEMORY_INDEX_PATH,
  MESSAGE_REACTIONS,
  SecretAskPurpose,
  SecretHttpRequest,
} from "@rakazo/contracts";
import { z } from "zod";
import { messageUserMaxLength } from "../runs/lifecycle/user-progress.js";
import { allowPrivateHttpSecretOrigins } from "../secrets/bot-secrets.js";

export const MAX_ASK_USER_OPTIONS = 3;

export const RememberInputSchema = z.object({
  operations: z
    .array(
      z.object({
        action: z.enum(["add", "replace", "remove"]),
        content: z.string().optional(),
        old_text: z.string().optional(),
        until: z
          .string()
          .optional()
          .describe(
            "For an instruction or state the user set for a period: the last date it holds (YYYY-MM-DD) or the event that ends it. Omit for lasting facts.",
          ),
      }),
    )
    .min(1),
  path: z
    .string()
    .optional()
    .describe(`Another existing memory document to edit. Defaults to ${MEMORY_INDEX_PATH}.`),
  shared: z
    .boolean()
    .optional()
    .describe(
      "Edit the Space's shared memory, read by every bot here: rules, decisions and facts about the user or team that all bots should follow. Your own role and how you work stay in yours.",
    ),
});

// The owner flag can land in process.env after static imports run (loadRootEnv
// parses .env once the entry module is already executing), so the model-facing
// surface is built lazily on first tool access instead of at module scope.
let secretAskSurface:
  | {
      description: string;
      inputSchema: ConnectorTool["inputSchema"];
    }
  | undefined;
function secretAskToolSurface() {
  const allowPrivateHttpOrigins = allowPrivateHttpSecretOrigins();
  secretAskSurface ??= {
    description: `Collect a credential in a masked field. Supply credential to save a named API credential for this bot and user at one ${
      allowPrivateHttpOrigins
        ? "HTTPS origin, or an HTTP origin on a private LAN host"
        : "HTTPS origin"
    }, or connectionId for a one-use connector code. Credential names must start with a lowercase letter and use only lowercase letters, digits, hyphens, or underscores (max 64 characters). For a website login the user wants saved, use auth {type:"login"} with the HTTPS origin of the sign-in form's page or frame, and fields with the labels the site signs in with (default Username and Password); the card asks for each, and browser_act fill_secret types one by its label. The user decides which fields are hidden: a hidden field is typed only into a password field. A field whose label is an ID, phone, email or username starts visible on the card and any other starts hidden, so label each field by what the site calls it. If one is refused in another field, ask again with replace true so the user can make it visible. The user may choose not to save a login: the result then says saved false, the login works only until this run ends, and a later run must ask again, so never say it was saved. For a value this bot's shell commands need, use auth {type:"command"} with no origin; it is exported to them as an environment variable named after the credential in upper case with hyphens as underscores (netbird-setup-key becomes $NETBIRD_SETUP_KEY); browser_act fill_secret cannot type it, so never use it for a website sign-in. Use auth {type:"card"} for a payment card, which you see only as brand, last four and expiry, and {type:"contact"} for an address, phone or email named for who or where (home, mom); neither has an origin. Existing named credentials are reused unless replace is true, as is a site's saved login. A sign-in without a password, such as fields ["ID number","Phone"], still uses auth {type:"login"}; never ask for those in chat or on the screen. For a code the site texted or emailed somewhere you cannot read, use oneTimeCode {origin} with the page's HTTPS origin: you never see the code, browser_act fill_code types it, and a wrong or new code needs a new request. Never ask for a code in chat. For CAPTCHA, passkeys, or anything else that needs the live desktop, call request_takeover.`,
    inputSchema: {
      oneOf: [
        {
          type: "object",
          properties: {
            label: { type: "string" },
            purpose: { type: "string", enum: SecretAskPurpose.options },
            // Input shape, so origin stays optional for a command variable.
            credential: z.toJSONSchema(
              botSecretDestinationSchema({ allowPrivateHttpOrigin: allowPrivateHttpOrigins }),
              { io: "input" },
            ),
            replace: {
              type: "boolean",
              description: "Ask the user to replace a saved value or a login's site.",
            },
            fields: {
              type: "array",
              items: { type: "string" },
              minItems: 1,
              maxItems: LOGIN_FIELD_LIMIT,
              description:
                "For a login: the labels of the values the site signs in with, in order, such as Email and Password or ID number and Phone number.",
            },
          },
          required: ["label", "purpose", "credential"],
          additionalProperties: false,
        },
        {
          type: "object",
          properties: {
            label: { type: "string" },
            purpose: { type: "string", enum: SecretAskPurpose.options },
            connectionId: { type: "string" },
          },
          required: ["label", "purpose", "connectionId"],
          additionalProperties: false,
        },
        {
          type: "object",
          properties: {
            label: { type: "string" },
            purpose: { type: "string", enum: SecretAskPurpose.options },
            oneTimeCode: {
              type: "object",
              properties: { origin: { type: "string" } },
              required: ["origin"],
              additionalProperties: false,
            },
          },
          required: ["label", "purpose", "oneTimeCode"],
          additionalProperties: false,
        },
      ],
    },
  };
  return secretAskSurface;
}

/** Questions, messages, secrets, plots, pages and connectors. */
export const conversationTools: ConnectorTool[] = [
  {
    name: "ask_user",
    description:
      "Ask the user one short question with tappable options, two ideally and three at most, then wait for their pick; they can still type their own. Use it instead of listing choices in text, only for decisions you should not make yourself, and to get approval on a draft before it is sent in their name. Put what they are deciding about, such as a draft email with its recipients, in `detail`.",
    inputSchema: {
      type: "object",
      properties: {
        question: { type: "string", maxLength: 240 },
        detail: { type: "string", maxLength: 4_000 },
        options: {
          type: "array",
          items: { type: "string", minLength: 1, maxLength: 80 },
          minItems: 2,
          maxItems: MAX_ASK_USER_OPTIONS,
          uniqueItems: true,
        },
      },
      required: ["question", "options"],
    },
  },
  {
    name: "message_user",
    // Read lazily: the cap comes from process.env, which may be filled after import.
    get description() {
      return `Post a short, friendly progress line to the user in this chat right away. Does not end your turn. Use it once at the start to name the first step, then only at real milestones in long work. No tool logs, thinking, tool names, ids, or play-by-play of calls. HARD LIMIT: cut off silently at ${messageUserMaxLength()} characters, so never put your final answer, a report, or any long-form content here \u2014 it will arrive mangled and the user will never see the rest. Always write your complete final answer in your normal reply, not here.`;
    },
    get inputSchema() {
      return {
        type: "object",
        properties: {
          message: {
            type: "string",
            maxLength: messageUserMaxLength(),
            description:
              "Short user-visible update, not the final answer \u2014 longer text is silently truncated.",
          },
        },
        required: ["message"],
      };
    },
  },
  {
    name: "react",
    description:
      "React to a message in this chat with one emoji. Use it for small things, like thanks, OK, got it or sounds good, instead of writing a filler reply; send no text alongside it. Defaults to the message that triggered this turn.",
    inputSchema: {
      type: "object",
      properties: {
        emoji: {
          type: "string",
          enum: [...MESSAGE_REACTIONS],
          description: "Emoji reaction to add.",
        },
        message_id: {
          type: "string",
          description:
            "Optional message ID in this thread to react to; defaults to the latest user message.",
        },
      },
      required: ["emoji"],
    },
  },
  {
    name: "show_status",
    description:
      "Post a compact key-to-value status card in this chat (for example Flight AC123 -> On time, Gate -> B14). Use it when a short structured status reads better as a card than as a sentence.",
    inputSchema: {
      type: "object",
      properties: {
        lines: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: {
            type: "object",
            properties: {
              key: { type: "string", maxLength: 80 },
              value: { type: "string", maxLength: 200 },
            },
            required: ["key", "value"],
          },
        },
      },
      required: ["lines"],
    },
  },
  {
    name: "show_cards",
    description:
      "Post a swipeable row of visual result cards in this chat for products, flights, hotels, places, or search results when a handful of visual cards beats a text list.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", maxLength: 120 },
        items: {
          type: "array",
          minItems: 1,
          maxItems: 12,
          items: {
            type: "object",
            properties: {
              title: { type: "string", maxLength: 160 },
              subtitle: { type: "string", maxLength: 240 },
              imageUrl: { type: "string", maxLength: 2048 },
              price: { type: "string", maxLength: 60 },
              rating: { type: "string", maxLength: 40 },
              url: { type: "string", maxLength: 2048 },
              badges: {
                type: "array",
                maxItems: 4,
                items: { type: "string", maxLength: 40 },
              },
              meta: { type: "string", maxLength: 160 },
            },
            required: ["title"],
          },
        },
      },
      required: ["items"],
    },
  },
  {
    name: "show_weather",
    description:
      "Post a structured weather card in this chat with current conditions and an optional multi-day forecast, when the person wants more than a one-line answer.",
    inputSchema: {
      type: "object",
      properties: {
        location: { type: "string", maxLength: 120 },
        temperature: { type: "string", maxLength: 32 },
        condition: { type: "string", maxLength: 80 },
        icon: {
          type: "string",
          enum: ["sun", "partly_cloudy", "cloud", "rain", "snow", "storm", "wind", "fog"],
        },
        high: { type: "string", maxLength: 24 },
        low: { type: "string", maxLength: 24 },
        humidity: { type: "string", maxLength: 32 },
        wind: { type: "string", maxLength: 40 },
        forecast: {
          type: "array",
          maxItems: 7,
          items: {
            type: "object",
            properties: {
              day: { type: "string", maxLength: 40 },
              high: { type: "string", maxLength: 24 },
              low: { type: "string", maxLength: 24 },
              condition: { type: "string", maxLength: 80 },
              icon: {
                type: "string",
                enum: ["sun", "partly_cloudy", "cloud", "rain", "snow", "storm", "wind", "fog"],
              },
            },
            required: ["day", "high"],
          },
        },
      },
      required: ["location", "temperature", "condition"],
    },
  },
  {
    name: "show_places",
    description:
      "Post a places card with an interactive map of coordinates and clickable place rows for restaurants, venues, landmarks, or local search results, when a map helps.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", maxLength: 120 },
        items: {
          type: "array",
          minItems: 1,
          maxItems: 12,
          items: {
            type: "object",
            properties: {
              name: { type: "string", maxLength: 160 },
              category: { type: "string", maxLength: 80 },
              rating: { type: "string", maxLength: 40 },
              priceLevel: { type: "string", maxLength: 20 },
              address: { type: "string", maxLength: 240 },
              distance: { type: "string", maxLength: 40 },
              lat: { type: "number", minimum: -90, maximum: 90 },
              lng: { type: "number", minimum: -180, maximum: 180 },
              url: { type: "string", maxLength: 2048 },
            },
            required: ["name"],
          },
        },
      },
      required: ["items"],
    },
  },
  {
    name: "show_html",
    description:
      "Render a compact self-contained HTML widget or preview inline in chat inside a sandboxed frame (no external network requests). Prefer save_page for full reports or dashboards.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", maxLength: 120 },
        html: { type: "string", maxLength: 65_536 },
        height: { type: "integer", minimum: 120, maximum: 720 },
      },
      required: ["title", "html"],
    },
  },
  {
    name: "render_ui",
    description:
      "Render a structured visual card inline in chat using the json-render spec (root + elements map). Use this single tool for weather cards, places with interactive coordinate maps, flights, hotels, bank summaries, comparisons, metrics, status cards and tables when a card reads better than a sentence or two; a quick answer needs no card. Components: Card(title,subtitle,footer,children), Stack(direction:vertical|horizontal,gap:sm|md|lg,wrap,children), Grid(columns:1-4,gap,children), Text(content,variant:title|heading|body|muted|mono), Metric(label,value,change,detail), Badge(label,tone:default|success|warning|destructive), KeyValue(items:[{label,value}]), ListItem(title,subtitle,meta,badge,imageUrl,url), Map(markers:[{label,lat,lng,subtitle,url}]), Table(columns,rows), LinkButton(label,url), Image(src,alt), Divider.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", maxLength: 120 },
        spec: {
          type: "object",
          properties: {
            root: { type: "string", maxLength: 64 },
            elements: {
              type: "object",
              additionalProperties: {
                type: "object",
                properties: {
                  type: {
                    type: "string",
                    enum: [
                      "Card",
                      "Stack",
                      "Grid",
                      "Text",
                      "Metric",
                      "Badge",
                      "KeyValue",
                      "ListItem",
                      "Map",
                      "Table",
                      "LinkButton",
                      "Image",
                      "Divider",
                    ],
                  },
                  props: { type: "object" },
                  children: { type: "array", items: { type: "string" } },
                },
                required: ["type", "props"],
              },
            },
            state: { type: "object" },
          },
          required: ["root", "elements"],
        },
      },
      required: ["spec"],
    },
  },
  {
    name: "request_secret",
    get description() {
      return secretAskToolSurface().description;
    },
    // The original schema is credential XOR connectionId. The wire schema is one
    // object, so a valid credential may also carry connectionId; the executor
    // keeps that credential and uses connectionId only when no credential was sent.
    get inputSchema() {
      return secretAskToolSurface().inputSchema;
    },
  },
  {
    name: "generate_secret",
    description:
      'Create a random password or key and save it for this bot and user; you never see the value. For a new website account, use type "login" with the sign-up site and the username, then type both into the form with browser_act fill_secret; add command: true only when a CLI also needs the password and the site offers no token or browser sign-in for it; that saves it as the command variable <name>-password too. For a value shell commands need, such as a database password you are setting up, use type "command"; it is exported like a request_secret command variable, so pass it from the environment instead of writing it out. Set rules only when the site or tool restricts characters, for example symbols: false for a value inside a URL. An existing credential is never replaced.',
    inputSchema: z.toJSONSchema(GenerateSecretInput, { io: "input" }),
  },
  {
    name: "list_secrets",
    description:
      "List saved credentials with their destinations and command variables, cards (brand, last four, expiry), contacts (all fields) and notes on when to use each. Values are never returned.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "secret_request",
    description:
      "Make an authenticated HTTPS request using a saved credential name. The backend injects authentication only at its saved origin. Redirects are rejected; response echoes of the credential are redacted. Use normal request URLs and bodies without secret placeholders. A paged response returns its Link header as links (request links.next to read on) and paging headers such as x-next-page or x-total-count in headers; when an API pages by headers, build the next page's URL by that API's rules. A missing links.next alone does not mean the list is complete.",
    inputSchema: z.toJSONSchema(SecretHttpRequest, { io: "input" }),
  },
  {
    name: "forget_secret",
    description:
      "Remove a saved credential for this bot and user, preventing future requests from using it.",
    inputSchema: z.toJSONSchema(z.object({ name: BotSecretName })),
  },
  {
    name: "render_plot",
    description:
      'Render a chart from tabular data as a PNG and attach it to the chat. Backed by Observable Plot: bar, line, area, scatter, histogram, heatmap, box plot, facets, and more via a declarative JSON spec. Call with {"charts": true} FIRST to list every chart type with a complete runnable example spec ({"charts": "<keyword>"} searches), then copy the closest example and substitute your rows and columns. {"help": true} returns the full guide. Pass rows inline as data, or data_path for a .csv/.tsv/.json file in your home.',
    inputSchema: {
      type: "object",
      properties: {
        charts: {
          description:
            'true lists all chart types with runnable example specs; a keyword string (e.g. "distribution", "share", "trend") searches them.',
        },
        help: {
          type: "boolean",
          description: "Return the full render_plot skill guide instead of rendering.",
        },
        spec: {
          type: "object",
          description:
            "Declarative Observable Plot spec: {title?, width?, height?, x?, y?, color?, fx?, fy?, marks: [{type, options, transform?, data?}]}.",
        },
        data: {
          type: "array",
          description: "Rows as objects, shared by marks without their own data.",
        },
        data_path: {
          type: "string",
          description:
            "Workspace path of a .csv, .tsv, or .json rows file to load instead of inline data.",
        },
        path: {
          type: "string",
          description: "Output PNG path in this bot's home. Default charts/plot-<n>.png.",
        },
        attach: {
          type: "boolean",
          description: "Attach the rendered PNG to the chat (default true).",
        },
      },
    },
  },
  {
    name: "save_page",
    description:
      'Save a page the user opens from the chat, only for a report or dashboard, a table or a set of charts, something they asked for as a page, or work they will come back to and iterate on. A merely long answer does not qualify: keep that in chat. Once saved, give the user one or two lines and the link, never the body. Pass the page as JSX source written against the Rakazo page kit; call with {"help": true} first for the kit guide. Problems come back with line numbers and nothing is saved. To change a page, pass its pageId with edits (applied together, or not at all) or full source; pass only pageId to read its current source. A result with sharedByLink is a page the user shared: anyone with its link sees each save at once. A read also returns readerState: what the user set on the page controls that save.',
    inputSchema: {
      type: "object",
      properties: {
        help: { type: "boolean", description: "Return the page kit guide instead of saving." },
        pageId: { type: "string", description: "The page to read or update." },
        title: { type: "string", description: "Page title; required for a new page." },
        source: { type: "string", description: "The whole page as JSX." },
        edits: {
          type: "array",
          description: "Changes to the current source; each find must occur exactly once.",
          items: {
            type: "object",
            properties: { find: { type: "string" }, replace: { type: "string" } },
            required: ["find", "replace"],
          },
        },
        images: {
          type: "object",
          description:
            'Pictures to keep with the page, each shown in the source as "image:<name>". Map each name to an http(s) address, a chat file\'s artifactId or a path on your computer. Later saves keep the ones the source still shows.',
          additionalProperties: { type: "string" },
        },
      },
    },
  },
  {
    name: "add_mcp_server",
    description:
      "Connect a remote MCP tool server to this Space when the user asks you to add one and provides the details (URL, optional token/headers). The server is created immediately and an approval card appears in the chat; its tools reach you once the user approves it there. Do not invent endpoints; only use details the user provided. Local (stdio) servers can only be added by an admin in Settings.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: 'Display name, e.g. "Brex".' },
        transport: {
          type: "string",
          enum: ["streamable_http", "sse"],
          description: "streamable_http for modern HTTP servers, sse for legacy HTTP servers.",
        },
        endpoint: {
          type: "string",
          description: "HTTPS URL of the remote MCP server.",
        },
        headers: {
          type: "object",
          description: 'HTTP headers for remote transports, e.g. {"Authorization": "Bearer ..."}.',
        },
        secret: {
          type: "string",
          description: "Static access token, equivalent to an Authorization: Bearer header.",
        },
        assign_to_self: {
          type: "boolean",
          description:
            "Assign the server to you so its tools are usable in this conversation (default true).",
        },
      },
      required: ["name", "transport", "endpoint"],
    },
  },
  {
    name: "remove_mcp_server",
    description:
      "Remove one of the user's remote MCP tool servers from this Space when they ask, along with its saved credentials. Local (stdio) servers are removed in Settings.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "The server's display name." },
      },
      required: ["name"],
    },
  },
  {
    name: "remember",
    description: `Edit your memory. Each entry is one lasting fact in a short plain sentence, not an instruction to yourself. Record a decision as it now stands, not a dated log of who approved what when; when memory holds such a log, replace all of it with the current state; keep long approved text in a file and its path here. Open loops such as waiting for a reply, task progress, one-off details and promises do not belong; the lasting result of finished work, such as where it was saved, does. Operations apply all or none, and the ${BOT_MEMORY_MAX_BYTES / 1024} KB limit counts only the result, so one call can make room and add: remove what ended or is outdated, merge duplicates, rewrite dated histories as how things now stand, or move detail to a file, rather than abbreviating. Save lasting facts without asking first, and mention the save in passing in your reply.`,
    inputSchema: z.toJSONSchema(RememberInputSchema, { io: "input" }),
  },
  {
    name: "delete_shared_memory",
    description:
      "Delete a Space shared memory document when the user asks. MEMORY.md cannot be deleted; edit it with remember instead.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Document name, for example team.md." },
      },
      required: ["path"],
    },
  },
];
