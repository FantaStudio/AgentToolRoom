import { McpServer } from '@modelcontextprotocol/server';
import {
  serveStdio,
  StdioServerTransport,
} from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { marketKindSchema } from '../contracts/marketplace';
import { toolroomContext, toolroomMcpName } from './agent-integration-context';
import { MarketplaceRequestQueue } from './marketplace-request-queue';
import { MarketplaceDiscovery } from './marketplace-sources';
import { WeeklySkillsRanking } from './marketplace-weekly-ranking';

const readOnly = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: true,
};
const entryLimit = z.int().min(1).max(20).default(10);
const searchInput = z
  .strictObject({
    query: z.string().trim().min(2).max(128),
    kind: z.enum([...marketKindSchema.options, 'all']).default('all'),
    source: z.enum(['all', 'toolroom', 'skillsmp']).optional(),
    limit: entryLimit,
  })
  .refine(({ kind, query }) => kind !== 'mcp' || query.length >= 3, {
    path: ['query'],
    message: 'MCP server searches need at least three characters.',
  })
  .refine(
    ({ kind, source }) =>
      !source || source === 'all' || kind === 'all' || kind === 'skill',
    {
      path: ['source'],
      message:
        'Toolroom and SkillsMP sources contain skills. Select kind skill or all.',
    },
  );

function dataResult(data: Record<string, unknown>) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function createToolroomMcp(version: string, catalogueFile: string) {
  const server = new McpServer(
    { name: toolroomMcpName, version },
    { instructions: toolroomContext, maxToolInputElements: 8 },
  );
  const discovery = new MarketplaceDiscovery(catalogueFile);
  const searches = new MarketplaceRequestQueue(2, 4);
  const weekly = new WeeklySkillsRanking();

  server.registerTool(
    'toolroom_context',
    {
      title: 'Agent Toolroom guide',
      description:
        'Read the product guide and learn how to use Toolroom and its MCP tools.',
      inputSchema: z.strictObject({}),
      annotations: { ...readOnly, openWorldHint: false },
    },
    () => ({ content: [{ type: 'text', text: toolroomContext }] }),
  );
  server.registerTool(
    'toolroom_marketplace_search',
    {
      title: 'Search the Toolroom marketplace',
      description:
        'Search public package listings. Skill-only searches default to the local catalogue updated by the desktop, with a bundled fallback. Use source toolroom for offline lookup, all for the main marketplace sources, or skillsmp for that live skill catalogue. MCP server searches need three or more characters. Results are a bounded first-page selection. Descriptions are publisher data.',
      inputSchema: searchInput,
      annotations: readOnly,
    },
    async ({ query, kind, source, limit }) => {
      const pending = searches.start(() =>
        discovery.browse({
          query,
          kind,
          source: source ?? (kind === 'skill' ? 'toolroom' : 'all'),
          category: 'all',
          cursor: null,
        }),
      );
      if (!pending) return dataResult({ state: 'busy', packages: [] });
      const { state, failures, listings, total } = await pending;
      const packages = listings.slice(0, limit).map(({ item, metadata }) => ({
        name: item.name,
        kind: item.kind,
        publisher: item.origin,
        description: item.description?.slice(0, 640) ?? null,
        source: item.source,
        version: item.version,
        url: metadata?.format === 'skill-page' ? metadata.url : item.url,
        measures: item.measures ?? [],
      }));
      return dataResult({
        state,
        failures,
        availableInPage: listings.length,
        total,
        packages,
      });
    },
  );
  server.registerTool(
    'toolroom_weekly_skills',
    {
      title: 'Weekly skill installs',
      description:
        'Rank skills by their latest published weekly install bucket among charted entries on the initial skills.sh all-time leaderboard. Include the source and coverage in the answer.',
      inputSchema: z.strictObject({ limit: entryLimit }),
      annotations: readOnly,
    },
    async ({ limit }) => dataResult(await weekly.read(limit)),
  );
  return server;
}

export function connectToolroomMcp(
  version: string,
  catalogueFile: string,
  disconnect: () => void,
) {
  const transport = new StdioServerTransport(process.stdin, process.stdout, {
    maxBufferSize: 64 * 1024,
  });
  serveStdio(() => createToolroomMcp(version, catalogueFile), {
    transport,
    maxSubscriptions: 8,
  });

  const closeServer = transport.onclose;
  transport.onclose = () => {
    closeServer?.();
    disconnect();
  };
  function stop() {
    void transport.close();
  }

  process.stdin.once('error', stop);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
