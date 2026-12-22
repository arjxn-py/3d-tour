export interface Article {
  text: string;
  url: string;
  photo?: { url: string; credit: string };
}

interface Page {
  title: string;
  extract?: string;
  fullurl: string;
  thumbnail?: { source: string };
  pageimage?: string;
}

const BATCH = 20;
const PRONUNCIATION = / ?\([^()]*(\([^()]*\)[^()]*)*\)/;
const API = 'https://en.wikipedia.org/w/api.php?';
const articles = new Map<string, Promise<Article | undefined>>();

async function fetchArticles(titles: string[]): Promise<Map<string, Article>> {
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    prop: 'extracts|pageimages|info',
    inprop: 'url',
    exintro: '1',
    explaintext: '1',
    exsentences: '3',
    exlimit: `${BATCH}`,
    pilimit: `${BATCH}`,
    pithumbsize: '330',
    piprop: 'thumbnail|name',
    titles: titles.join('|')
  });
  const response = await fetch(API + query);
  const { query: found }: { query: { pages: Page[] } } = await response.json();
  return new Map(
    found.pages.map(({ title, extract, fullurl, thumbnail, pageimage }) => [
      title,
      {
        text: (extract ?? '').replace(PRONUNCIATION, ''),
        url: fullurl,
        photo: thumbnail && {
          url: thumbnail.source,
          credit: `https://en.wikipedia.org/wiki/File:${encodeURIComponent(pageimage!)}`
        }
      }
    ])
  );
}

export function read(titles: (string | undefined)[]): Promise<Article | undefined>[] {
  const wanted = titles.filter(title => title !== undefined);
  const missing = [...new Set(wanted)].filter(title => !articles.has(title));
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const answer = fetchArticles(batch);
    for (const title of batch) {
      const article = answer.then(found => found.get(title));
      article.catch(() => articles.delete(title));
      articles.set(title, article);
    }
  }
  return titles.map(async title => {
    try {
      return title && (await articles.get(title)) || undefined;
    } catch {
      return undefined;
    }
  });
}
