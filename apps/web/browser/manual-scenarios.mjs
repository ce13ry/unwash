import { setSession } from './p1-clerk-fixture.mjs';

const { document, location, URLSearchParams, fetch } = globalThis;
const buttons = [...document.querySelectorAll('button[data-scenario]')];
const status = document.querySelector('[role="status"]');
const issue = document.querySelector('[role="alert"]');

for (const button of buttons) {
  button.addEventListener('click', async () => {
    for (const option of buttons) option.disabled = true;
    issue.textContent = '';
    status.textContent = 'Preparing your test account…';
    try {
      const query = new URLSearchParams({ scenario: button.dataset.scenario });
      const response = await fetch('/api/__fixtures/scenario?' + query, {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Scenario setup failed.');
      const { subject, destination } = await response.json();
      setSession(subject);
      location.assign(destination);
    } catch {
      status.textContent = '';
      issue.textContent = 'The scenario could not open. Try again.';
      for (const option of buttons) option.disabled = false;
      button.focus();
    }
  });
}

globalThis.addEventListener('pageshow', () => {
  status.textContent = '';
  for (const button of buttons) button.disabled = false;
});
