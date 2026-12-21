# MagaMailer: email campaign safeguards

MagaMailer is an outbound email app I built for Maga Digitals. This portfolio sample shows three parts of the app that can be tested without a mailbox, a database, or a sending account.

- **Template rendering:** Matches spreadsheet column names to template fields. If a required value is blank or missing, rendering stops rather than leaving a placeholder in the email.
- **Follow-up timing:** Validates delays and calculates the next due time from the previous send. The sample includes the logic, not a job that sends anything.
- **Reply classification:** Separates human replies from automatic responses, read receipts, and delivery failures. A temporary delivery delay is not treated as a permanent bounce. In production, this classification informs whether a follow-up is stopped or held for review.

## Run the tests

Use Node.js 22 or newer.

    npm ci
    npm test

The tests use synthetic examples. This is a source sample from the production application, not a deployable copy. It contains no campaign records, credentials, production configuration, mailbox connections, or message-sending code.
