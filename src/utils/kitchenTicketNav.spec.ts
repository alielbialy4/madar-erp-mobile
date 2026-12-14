import assert from 'node:assert/strict';
import { webLinkToNav } from '@/navigation/sidebarNavMap';

const ticket = webLinkToNav('/kitchen/ticket/77');
assert.ok(ticket);
assert.equal(ticket!.kind, 'more');
if (ticket!.kind === 'more') {
  assert.equal(ticket.screen, 'KitchenTicketPreview');
  assert.equal((ticket.params as { id?: number }).id, 77);
}

const printJobs = webLinkToNav('/kitchen/print-jobs');
assert.ok(printJobs);
assert.equal(printJobs!.kind, 'more');
if (printJobs!.kind === 'more') {
  assert.equal(printJobs.screen, 'KitchenPrintJobs');
}

console.log('kitchenTicketNav.spec.ts: OK');
