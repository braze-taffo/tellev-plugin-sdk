module.exports = {
  activate(ctx) {
    ctx.provide("affection.getScore", (params) => {
      if (!ctx.permissions.check("storage")) return { needsStorage: true };
      const sid = (params && params.sessionId) || "default";
      return { score: Number(ctx.storage.session(sid).get("score") || 0) };
    }, "查询当前会话好感度");

    ctx.provide("affection.addScore", async (params) => {
      if (!ctx.permissions.check("storage")) return { needsStorage: true };
      const sid = (params && params.sessionId) || "default";
      const delta = Number(params?.delta ?? 1);
      if (!Number.isFinite(delta)) throw new Error("delta must be a finite number");
      const prev = Number(ctx.storage.session(sid).get("score") || 0);
      const next = prev + delta;
      ctx.storage.session(sid).set("score", next);
      if (ctx.permissions.check("events") && Math.floor(next / 100) > Math.floor(prev / 100)) {
        await ctx.emit("affection.onLevelUp", { sessionId: sid, score: next });
      }
      return { score: next };
    }, "增加好感度并在跨级时发布事件");
  }
};
