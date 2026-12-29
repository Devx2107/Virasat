export const memoryFields = 'id,author_id,content,audience,created_at';
export const questionPageSize = 16;
const libraryPageSize = 24;
const replyPageSize = 10;
const replyFields = 'id,memory_id,created_at,memory:virasat_family_memories!inner(author_id,content)';

// A descending timestamp and ID cursor keeps records with equal dates reachable.
export async function readLibraryPages(makeQuery, { cursor = null, depth = 1, pageSize = libraryPageSize } = {}) {
  const rows = [];
  let pages = 0;
  do {
    let query = makeQuery().order('created_at', { ascending: false }).order('id', { ascending: false });
    if (cursor) query = query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
    const { data, error } = await query.limit(pageSize + 1);
    if (error) throw error;
    const page = data.slice(0, pageSize);
    rows.push(...page);
    cursor = data.length > pageSize ? page.at(-1) : null;
    pages++;
  } while (cursor && pages < depth);
  return { rows, next: cursor, pages };
}

// Keep the query string small when several library pages have been opened.
export async function readLibraryRowsById(makeQuery, column, ids) {
  const rows = [], unique = [...new Set(ids)];
  for (let start = 0; start < unique.length; start += libraryPageSize) {
    const { data, error } = await makeQuery().in(column, unique.slice(start, start + libraryPageSize));
    if (error) throw error;
    rows.push(...data);
  }
  return rows;
}

export async function saveInvestigationComparison(client, investigation, result) {
  // Compare the stored UUID array in its original order as part of the update.
  const { data, error } = await client.from('virasat_investigations')
    .update({ comparison: result.comparison, neutral_question: result.neutralQuestion })
    .eq('id', investigation.id).eq('memory_ids', `{${investigation.memory_ids.join(',')}}`)
    .select('id').maybeSingle();
  if (error) throw error;
  return data;
}

export function familyQuestionQuery(client, familyId) {
  return client.from('virasat_family_questions')
    .select(`id,family_id,asked_by,question,created_at,replies:virasat_family_question_replies(${replyFields})`)
    .eq('family_id', familyId)
    .order('created_at', { ascending: false, referencedTable: 'replies' })
    .order('id', { ascending: false, referencedTable: 'replies' })
    .limit(replyPageSize + 1, { referencedTable: 'replies' });
}

export async function readQuestionReplies(client, question, { cursor = null, depth = 1 } = {}) {
  const first = (question.replies ?? []).slice(0, replyPageSize);
  const next = question.replies?.length > replyPageSize ? first.at(-1) : null;
  if (!cursor && (depth === 1 || !next)) return { rows: first, next, pages: 1 };
  const query = () => client.from('virasat_family_question_replies')
    .select(replyFields).eq('question_id', question.id);
  const page = await readLibraryPages(query, {
    cursor: cursor || next, depth: cursor ? depth : depth - 1, pageSize: replyPageSize,
  });
  return cursor ? page : { ...page, rows: [...first, ...page.rows], pages: page.pages + 1 };
}
