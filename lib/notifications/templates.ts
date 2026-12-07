/**
 * Message templates (Build Spec: "Notifications"). One source for the email
 * text and the WhatsApp parameters. In Meta, {{name}} becomes {{1}}, {{2}} … in
 * the order the variables first appear here.
 *
 * Differences from the spec: the hold times are variables (they are editable
 * in Settings), and `payment_reminder_card` exists because the spec's reminder
 * asks for a screenshot, which card payers don't have.
 */
export const templates = {
  application_received_pk: {
    subject: "Complete your payment: {{program}}",
    text: "Assalam o Alaikum {{name}}, thank you for applying to {{program}} at IMTA AI Institute. To confirm your seat, please send PKR {{amount}} to: {{payment_details}} Use reference: {{application_id}} Then upload your payment screenshot here: {{upload_link}} Your seat is held for {{hold_hours}} hours.",
  },
  payment_received: {
    subject: "We received your payment screenshot",
    text: "Thanks {{name}}, we've received your payment screenshot for {{program}}. We'll verify it within 12 hours and send your confirmation here.",
  },
  enrolment_confirmed: {
    subject: "Your seat in {{program}} is confirmed",
    text: "Congratulations {{name}}, your seat in {{program}} is confirmed! 🎉 Classes start {{start_date}}, {{schedule}}. Your class links, schedule and setup steps: {{welcome_link}} Questions? Reply here or email institute@imta.io.",
  },
  info_needed: {
    subject: "One more thing to confirm your seat",
    text: "Hi {{name}}, we need one more thing to confirm your seat: {{reason}}. Please upload it here: {{upload_link}}",
  },
  application_rejected: {
    subject: "About your application for {{program}}",
    text: "Hi {{name}}, we couldn't confirm your application for {{program}}: {{reason}}. If you think this is a mistake, reply here or email institute@imta.io.",
  },
  payment_reminder: {
    subject: "Your seat in {{program}} is still held",
    text: "Hi {{name}}, your seat in {{program}} is still held for you. Upload your payment screenshot here to confirm it: {{upload_link}}. The hold ends in {{hours_left}} hours.",
  },
  payment_reminder_card: {
    subject: "Your seat in {{program}} is still held",
    text: "Hi {{name}}, your seat in {{program}} is still held for you. Complete your card payment here to confirm it: {{upload_link}}. The hold ends in {{hours_left}} hours.",
  },
  scholarship_received: {
    subject: "We received your request",
    text: "Hi {{name}}, thank you for your scholarship request for {{program}}. We'll review it within 48 hours and reply here.",
  },
  class_reminder: {
    subject: "Starting soon: {{program}}",
    text: 'Reminder: {{program}} session {{session_number}}, "{{session_title}}", starts in 1 hour at {{time}}. Join: {{welcome_link}}',
  },
  admin_new_payment: {
    subject: "New payment to review: {{name}}",
    text: "New payment to review: {{name}}, {{program}}, PKR {{amount}}. Flags: {{flags}}. Review: {{admin_link}}",
  },
  admin_scholarship_request: {
    subject: "New scholarship request: {{application_id}}",
    text: "New scholarship request to review: {{application_id}}, {{program}}. Review: {{admin_link}}",
  },
  admin_review_waiting: {
    subject: "Payment waiting for review: {{application_id}}",
    text: "A payment has been waiting for review for {{hours}} hours: {{application_id}}, {{program}}. Review: {{admin_link}}",
  },
  admin_payment_problem: {
    subject: "Payment needs attention: {{application_id}}",
    text: "A card payment needs attention: {{application_id}}. {{problem}} Check it in the Stripe dashboard.",
  },
} as const;

export type TemplateName = keyof typeof templates;
export type StudentTemplate = Exclude<TemplateName, `admin_${string}`>;
export type AdminTemplate = Extract<TemplateName, `admin_${string}`>;

/** Variable names in order of first appearance: Meta's {{1}}, {{2}} … */
export function templateVariables(name: TemplateName): string[] {
  return [...new Set([...templates[name].text.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]))];
}

export function renderTemplate(name: TemplateName, variables: Record<string, string>) {
  const missing = templateVariables(name).filter((key) => !variables[key]);
  if (missing.length > 0) throw new Error(`template ${name} is missing: ${missing.join(", ")}`);
  const fill = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => variables[key] ?? "");
  return {
    subject: fill(templates[name].subject).replace(/\s+/g, " "),
    text: fill(templates[name].text),
    parameters: templateVariables(name).map((key) => variables[key]),
  };
}
