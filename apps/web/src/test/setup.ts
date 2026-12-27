import '@testing-library/jest-dom/vitest';

// jsdom has no modal dialogs. This keeps the parts the app relies on.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (
  this: HTMLDialogElement,
  returnValue?: string,
) {
  this.open = false;
  if (returnValue !== undefined) this.returnValue = returnValue;
  this.dispatchEvent(new Event('close'));
};
