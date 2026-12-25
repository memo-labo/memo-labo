import { DurableObject } from "cloudflare:workers";
import worker from "./worker.js";
import { PopularPageStore } from "./popular-pages.js";

export class PopularPages extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = new PopularPageStore(ctx.storage.sql);
  }
  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/view" && request.method === "POST") {
      const article = await request.text();
      return new Response(null, {status:this.store.record(article) ? 204 : 400});
    }
    if (path === "/top" && request.method === "GET") {
      const now = Date.now();
      return Response.json({items:this.store.top(now), updatedAt:new Date(now).toISOString()});
    }
    return new Response("Not found",{status:404});
  }
}
export default worker;
