module.exports = {
  activate(ctx) {
    ctx.ui.onAction("insert-cue", () => ({
      handled: true,
      insertText: "*我放轻脚步，听了听门外的动静。* ",
    }));
  }
};
