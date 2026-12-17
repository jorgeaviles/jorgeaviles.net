import { getPortfolioIndex } from '../lib/portfolio/published-index';
export const prerender = true;
export async function GET() {
  return Response.json(await getPortfolioIndex());
}
