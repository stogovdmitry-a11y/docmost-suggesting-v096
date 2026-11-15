import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
} from 'kysely';
import type { CompiledQuery } from 'kysely';
import { SuggestionService } from './suggestion.service';

it('stores a suggestion selection as a JSON object parameter', async () => {
  const selection = {
    anchor: { type: { client: 1, clock: 2 }, assoc: -1 },
    head: { type: { client: 1, clock: 3 }, assoc: -1 },
  };
  let parameters: readonly unknown[] = [];
  const driver = new DummyDriver();
  driver.acquireConnection = async () => ({
    executeQuery: async <R>(query: CompiledQuery) => {
      parameters = query.parameters;
      return { rows: [{ id: 'suggestion-id', selection }] as unknown as R[] };
    },
    streamQuery: async function* () {},
  });
  const db = new Kysely<any>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => driver,
      createIntrospector: (db) => new PostgresIntrospector(db),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  const service = new SuggestionService(db as any, {} as any);

  await service.create(
    {
      pageId: 'page-id',
      selection,
      originalText: 'old',
      replacementText: 'new',
    },
    'workspace-id',
    'author-id',
  );

  expect(parameters).toContain(selection);
  await db.destroy();
});
