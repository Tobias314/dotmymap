/** Lifetime of a screen: runs its clean-up when the user moves on. */
export class ScreenScope {
  private left = false;
  private readonly tasks: (() => void)[] = [];

  get active(): boolean {
    return !this.left;
  }

  /** Runs immediately if the screen is already gone (it was still loading). */
  onLeave(task: () => void): void {
    if (this.left) task();
    else this.tasks.push(task);
  }

  leave(): void {
    this.left = true;
    this.tasks.splice(0).forEach((t) => t());
  }
}

export type Screen = (el: HTMLElement, scope: ScreenScope, id: string) => void | Promise<void>;
