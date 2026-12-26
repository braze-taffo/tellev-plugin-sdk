module.exports = {
  activate(ctx) {
    ctx.provide("myapp.status", (params) => {
      if (!ctx.permissions.check("storage")) return { needsStorage: true };
      let count = Number(ctx.storage.get("count") || 0);
      if (params?.increment === true) ctx.storage.set("count", ++count);
      return { count, name: ctx.plugin.name };
    });
  }
};
