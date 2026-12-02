export class Disposer {
  private fns: (() => void)[] = [];

  add(fn: () => void): () => void {
    this.fns.push(fn);
    return fn;
  }

  dispose(): void {
    const fns = this.fns;
    this.fns = [];
    for (let i = fns.length - 1; i >= 0; i--) fns[i]?.();
  }
}
