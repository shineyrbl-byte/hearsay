// Demo data: a founder testing "an app that automatically chases late invoices for freelance designers".
// Written with deliberate traps: leading questions, a mid-interview pitch, polite compliments and "I'd pay" promises,
// alongside a few hard facts that cut the other way. A good analysis should NOT call the pricing assumption validated.

export const SAMPLE_ASSUMPTIONS = [
  'Freelance designers lose 2+ hours a month chasing late payments',
  'Late payment is one of their top 3 business frustrations',
  'They would pay €10/month for automatic payment chasing',
  'They find sending payment reminders themselves awkward',
];

export const SAMPLE_TRANSCRIPTS = `=== Interview: Maya, brand designer, solo ===
Me: Tell me about the last time a client paid you late.
Maya: October. A startup owed me €1,800 and paid 47 days late. I sent four reminder emails and one awkward WhatsApp.
Me: How long did that take you, all in?
Maya: Probably three hours across the month, mostly working up the nerve and rewording the emails so I didn't sound angry.
Me: How do you keep track of who owes you?
Maya: I keep a spreadsheet with due dates and I colour the row red when it's late. I check it every Monday.
Me: Have you tried any tools for this?
Maya: I pay €17 a month for Bonsai. It has automatic reminders but I turned them off because they felt robotic and one client complained.
Me: What happened after you turned them off?
Maya: I went back to writing them myself. Honestly the money comes in eventually, it's just the stress.

=== Interview: Tom, illustrator ===
Me: Don't you think chasing invoices is a huge waste of time?
Tom: Yeah, I guess it can be.
Me: Would you pay for an app that did it automatically?
Tom: Oh definitely, I'd pay for that for sure. Sounds great.
Me: How many late payments did you have this year?
Tom: Hmm, honestly most of my clients pay on time. Maybe one was late this year, and it was two weeks.
Me: How did you handle it?
Tom: I just sent a friendly email and they paid the next day. It wasn't a big deal.
Me: But in general it's frustrating, right?
Tom: Sure, I love the idea anyway.

=== Interview: Priya, runs a 3-person design studio ===
Me: Walk me through how invoicing works at the studio.
Priya: We bill monthly. About a third of clients pay late. Last year one client never paid at all and we lost €2,400.
Me: What did you do about that?
Priya: We hired a virtual assistant for 5 hours a week, part of her job is chasing payments. That costs us around €300 a month.
Me: How do you feel about sending the reminders yourself?
Priya: I don't mind at all. I call them directly, it's business. Calling works better than any email.
Me: What's the biggest headache running the studio?
Priya: Finding good clients, by far. Cash flow is second. Late payment is part of cash flow I suppose.

=== Interview: Lucas, motion designer ===
Me: How do you get paid by clients?
Lucas: Stripe invoices. They send automatic reminders, I never really think about it.
Me: We're building an app that chases late invoices automatically with smart, friendly messages. What do you think?
Lucas: Sounds cool. I might use it if it was cheap.
Me: How much would you pay?
Lucas: Maybe five euros? I don't know, I'd have to see it.
Me: When was the last time a payment problem cost you time?
Lucas: Can't remember, honestly. Stripe handles it.

=== Interview: Aïcha, UX freelancer ===
Me: Tell me about the last late payment you had.
Aïcha: In September an agency was six weeks late on €3,200. I waited a month before I even emailed them because I hate sending the reminder, I feel like I'm begging.
Me: What did you do in the end?
Aïcha: My partner wrote the email for me and I sent it. I also lost a weekend worrying about rent.
Me: How often does that happen?
Aïcha: Two or three times a year with agencies. Direct clients are fine.
Me: Have you ever looked for something to help?
Aïcha: I googled templates for polite reminder emails. I have a Notion page of them now that I copy paste from.`;
