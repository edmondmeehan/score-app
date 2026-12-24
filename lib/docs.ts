// Public policy pages. Text supports **bold** and [links](/path). Blocks: string = paragraph, { ul } = list, { h3 } = subheading.
export type Block = string | { ul: string[] } | { h3: string };
export type Section = { id: string; h: string; body: Block[] };
export type Doc = { title: string; eyebrow: string; summary: string; updated: string; draft?: boolean; sections: Section[] };

const COMPANY = 'ScoreDate, LLC';
const ADDRESS = '1133 Broadway, Suite 1301, New York, NY 10010';
const UPDATED = 'December 19, 2026';
const DRAFT = true; // flip to false once counsel has reviewed

export const DOCS: Record<string, Doc> = {
  terms: {
    title: 'Terms of Service', eyebrow: 'Legal', updated: UPDATED, draft: DRAFT,
    summary: 'The agreement between you and ScoreDate. Plain English where we can, precise where we have to be.',
    sections: [
      { id: 'who', h: 'Who we are', body: [
        `ScoreDate is an invite-only dating service operated by ${COMPANY} (“ScoreDate,” “we,” “us”), ${ADDRESS}. These Terms apply to the ScoreDate website at scoredate.app, the ScoreDate apps, and everything you can do in them (together, the “Service”).`,
        'By creating an account, joining the waitlist, or using the Service, you agree to these Terms, our [Privacy Policy](/legal/privacy), our [Community Guidelines](/legal/community) and our [Biometric Data Policy](/legal/biometric). If you don’t agree, please don’t use ScoreDate.',
      ] },
      { id: 'eligibility', h: 'Who can join', body: [
        'To be a member you must:',
        { ul: [
          'be at least **25 years old**;',
          'live in, or regularly spend time in, an area where ScoreDate is open;',
          'be legally able to enter a contract and not be barred from using the Service under any law;',
          'not be required to register as a sex offender anywhere, and not have been convicted of a violent or sexual crime;',
          'not have been removed from ScoreDate before, unless we’ve said in writing you can come back;',
          'be single or in an arrangement where dating is honest and consensual for everyone involved.',
        ] },
        'Membership is by invitation. Every application is reviewed, applying does not guarantee an invite, and we decide who receives invites and when.',
      ] },
      { id: 'verification', h: 'Verification', body: [
        'ScoreDate is built on verification. Before you can match or message, we ask you to:',
        { ul: [
          '**Confirm your identity** with a government ID and a live selfie through our identity verification partner.',
          '**Verify your credit band** through a soft credit inquiry by our credit data partner. A soft inquiry does not affect your credit score. We receive only your band (Elite, Strong, Solid or Building) and a 12-month trend, never your exact score or your credit report.',
          '**Match your photos** to your selfie so members know your pictures are really you.',
        ] },
        'You authorize these checks when you start them. Bands are re-checked about every six months to keep them current. If a check fails or can’t be completed, we may limit or close your account. Verification lowers risk but can’t eliminate it; please read our [Safety Center](/safety).',
      ] },
      { id: 'account', h: 'Your account', body: [
        'Keep your sign-in details private and tell us right away at support@scoredate.app if you think someone else has accessed your account. You’re responsible for what happens on your account. One person, one account.',
        'Your profile must be accurate and current. Don’t impersonate anyone, use someone else’s photos, or misstate your age, relationship status or anything else that matters to the people you meet. If you self-report your credit band, it must match your current credit score, and you must update it if your score moves into a different band.',
      ] },
      { id: 'conduct', h: 'How you agree to behave', body: [
        'You agree to follow the [Community Guidelines](/legal/community). In short, you won’t:',
        { ul: [
          'harass, threaten, stalk, bully, or intimidate anyone, on or off ScoreDate;',
          'ask any member for money, gifts, crypto, investments, loans or financial account details;',
          'post nudity, sexual content, hate speech, or anything violent or illegal;',
          'share another member’s band, messages, photos or personal information outside ScoreDate, including by screenshot or screen recording;',
          'send photos in chat that are sexual, violent, or of someone who hasn’t agreed to be shared;',
          'promote a business, sell anything, recruit, or solicit;',
          'use bots, scrape the Service, reverse-engineer it, or try to get around our security or limits;',
          'use ScoreDate if you’re under 25 or for anyone else.',
        ] },
        'Where your device lets us detect it, we record when someone takes a screenshot of a profile or chat. Our team reviews repeated screenshots, which can lead to a warning or suspension.',
      ] },
      { id: 'content', h: 'Your content', body: [
        'You own what you post (photos, prompts, messages). You give us a worldwide, non-exclusive, royalty-free license to host, store, display and process it only to run, improve and promote the Service to you and other members, and to keep ScoreDate safe. This license ends when you delete the content or your account, except where we must keep something for safety, legal or backup reasons for a limited time.',
        'We will only feature your story (for example, from the $50 Date Challenge) in ScoreDate marketing if you give us permission at the time, and you can withdraw it later.',
        'We may remove any content or account that we believe breaks these Terms or puts anyone at risk.',
      ] },
      { id: 'billing', h: 'Memberships, purchases and billing', body: [
        'ScoreDate offers paid plans (such as Membership, Premium and Reserve), a one-time Preview, Paused or Taken plans, and optional add-ons. Prices are shown before you buy.',
        { ul: [
          '**Subscriptions renew automatically** at the end of each period unless you cancel at least 24 hours before it ends.',
          'If you subscribe through the **Apple App Store or Google Play**, that store bills you and handles cancellations and refunds under its own terms. Cancel in your device’s subscription settings. Deleting the app or your account does not cancel a store subscription.',
          'Add-ons (like Extra matches, Spotlight and Notes) are consumed when used and are non-refundable except where the law or the store requires.',
          '**Event tickets** for in-person ScoreDate events are paid through Stripe, not the App Store. You get a full refund if you cancel at least as long before the event as shown on the event page, or if we cancel or reschedule the event. After that, tickets are non-refundable except where the law requires. A ticket is for you only and can’t be transferred or resold.',
          'Introductory or Founding Member offers apply only to eligible members and only as described when offered.',
          '**Founding Member price:** Founding Members get 14 days of Membership at no charge, starting when their account becomes active. After that, they can subscribe to Membership at the Founding Member price ($9.99 a month) through the App Store. The Founding Member price lasts for as long as that subscription stays active; if it is cancelled and expires, or isn’t started within 30 days after the free period ends, the Founding Member price is no longer available and regular prices apply. Upgrading to another plan doesn’t end it.',
          '**Founding Lifetime:** a limited number of one-time Founding Lifetime purchases may be offered. Founding Lifetime gives you the features of the Premium plan for as long as ScoreDate operates the Service, with no renewals. It is personal to your account and can’t be transferred. It doesn’t change these Terms: we can still suspend or remove an account that breaks them, and we may change what Premium includes over time. If ScoreDate stops operating the Service, Founding Lifetime ends with it. Refunds are handled by Apple under its policies.',
      ] },
        'If we change a price, we’ll tell you in advance, and the new price applies from your next renewal.',
      ] },
      { id: 'safety', h: 'Safety and your interactions', body: [
        'You’re responsible for your interactions with other members. ScoreDate does not run criminal background checks, and we can’t guarantee anyone’s identity, intentions or behavior, even with verification. Meet in public, tell a friend, and use the tools in our [Safety Center](/safety). If you’re in danger, call 911.',
        'Report anyone who makes you uncomfortable. A person on our team reviews every report and may warn, suspend or remove members. We’ll let you know when we’ve acted on your report, and we cooperate with law enforcement when required.',
        'Chat messages are scanned automatically for signs of scams (like requests for money or crypto) and harassment so we can show you a safety warning. Our team may review flagged messages. You can unmatch anyone at any time, which ends the chat for both of you.',
      ] },
      { id: 'termination', h: 'Leaving, pausing and removal', body: [
        'You can pause or delete your account at any time in Settings. We may suspend or remove an account, with or without notice, if we believe it breaks these Terms, creates risk, or is required by law. If we remove you for breaking these Terms, you won’t be entitled to a refund of unused time, except where the law or the store requires.',
      ] },
      { id: 'disclaimers', h: 'Disclaimers', body: [
        'The Service is provided “as is” and “as available.” To the fullest extent the law allows, we disclaim all warranties, express or implied, including fitness for a particular purpose and non-infringement. We don’t promise you’ll find a match, and we aren’t responsible for the conduct of any member on or off ScoreDate.',
        'ScoreDate is not a credit bureau, lender or credit repair service, and nothing on ScoreDate is financial advice.',
      ] },
      { id: 'liability', h: 'Limits on our liability', body: [
        'To the fullest extent the law allows, ScoreDate will not be liable for indirect, incidental, special, consequential or punitive damages, or for lost profits, data or goodwill. Our total liability for any claim relating to the Service is limited to the greater of the amount you paid us in the 12 months before the claim or $100. Some places don’t allow these limits, so they may not apply to you.',
      ] },
      { id: 'disputes', h: 'Disputes', body: [
        'Most concerns can be solved quickly. Before filing any claim, email legal@scoredate.app with a description, and give us 30 days to try to resolve it informally.',
        'These Terms are governed by the laws of the State of New York, without regard to conflict-of-law rules. Any claim not resolved informally will be brought in the state or federal courts located in New York County, New York, and you and we consent to that jurisdiction, except where the law of your place of residence gives you the right to bring a claim locally.',
      ] },
      { id: 'changes', h: 'Changes to these Terms', body: [
        'We may update these Terms as ScoreDate grows. If a change is material, we’ll tell you by email or in the app before it takes effect. Continuing to use ScoreDate after that means you accept the updated Terms.',
      ] },
      { id: 'contact', h: 'Contact', body: [
        `${COMPANY}, ${ADDRESS}. Email support@scoredate.app for help or legal@scoredate.app for legal notices.`,
      ] },
    ],
  },

  privacy: {
    title: 'Privacy Policy', eyebrow: 'Legal', updated: UPDATED, draft: DRAFT,
    summary: 'What we collect, why, who we share it with, and the choices you have. We built ScoreDate to know as little as it needs to.',
    sections: [
      { id: 'short', h: 'The short version', body: [
        { ul: [
          'We store your **credit band and 12-month trend**, never your exact score or credit report.',
          'Your **ID images and ID selfie stay with our verification partner**, not on ScoreDate’s servers.',
          'We **don’t sell** your personal information. On our public website we use Meta and Google ad tags to measure whether our ads bring people to the waitlist, and you can opt out any time. They never run inside the ScoreDate app.',
          'Other members only ever see what’s on your profile. The member map shows **neighborhoods, never people**, and only for groups of 25 or more.',
          '**Sensitive details** (religion, political views, who you want to date, and the selfie face check) are used only to run ScoreDate and match you, never for advertising. Religion and politics are optional.',
          'You can delete your account any time in Settings.',
        ] },
      ] },
      { id: 'collect', h: 'What we collect', body: [
        { h3: 'You give us' },
        { ul: [
          'Your application to join: name, email, zip code, what you do, an invite or referral code if you have one, and, if you add them, your Instagram handle, LinkedIn link, a short note on why you want to join and a photo. Only the ScoreDate team sees your application; we use it to decide whether to invite you.',
          'Account and profile: name, birth year, gender, who you’d like to meet, photos, job, neighborhood, prompts, money values, optional song and Instagram handle.',
          'Messages, photos you send in chat, reactions to messages, Notes, likes, date plans and event RSVPs you send through ScoreDate.',
          'At events: when your member pass is scanned at the door (check-in), the people you tap a heart on (kept private unless they tap you too, which opens a chat), hellos you send to members who are there, and whether you chose “Hide me” for that event. Only checked-in or going members who match your preferences can see you, and never across a block.',
          'Answers you give in Hot or Financially Compatible rounds, and any $50 Date Challenge story you choose to submit.',
          'Event and date locations you enter, which are completed using Google Places.',
          'Optional profile details you choose to add, such as what you’re looking for, pets, religion and political views, your prompts and your “My NYC” places. Religion and politics are shown on your profile only if you pick them, and you can remove them any time. If you turn on “This matters to me”, we use your answer to show you only members who share it, and to show you only to them.',
          'Voice intros you record for your profile, and voice notes you send in chat. Voice notes are deleted 24 hours after the other person first plays them, or after 7 days if never played; if either of you reports the other, voice notes between you are kept for up to 30 days so our safety team can review them. Someone could still record a voice note with another device.',
          'Answers to “Go deeper” questions in a chat (shown to the other person only after you’ve both answered), daily-question answers, “see them again?” answers and any private notes you write after a date (only you see these), and your monthly “how does dating feel?” check-in (used only in aggregate).',
          'Support requests and reports you file.',
        ] },
        { h3: 'From verification' },
        { ul: [
          '**Identity:** our verification partner tells us whether your ID and selfie check passed, failed or needs review. We don’t receive or store your ID images.',
          '**Credit:** our credit data partner returns your band and trend from a soft inquiry. We don’t receive your score, report, accounts or balances.',
          '**Self-reported band:** while credit verification isn’t available, you choose your band yourself from a credit score you look up (for example on Credit Karma, Credit Sesame or your bank’s app). We store only the band and trend you choose, labeled self-reported, and never pull your credit.',
          '**Photos:** we compare each profile photo with a live selfie to confirm it’s you and store only the result and a similarity score. See the [Biometric Data Policy](/legal/biometric).',
        ] },
        { h3: 'Automatically' },
        { ul: [
          'Device and usage: device type, browser, app version, pages visited, a random visitor ID and session ID, the referring site, and city-level location derived from your connection. We do not store your IP address in our analytics.',
          'Verification security signals: when you complete your profile basics, start your ID check or upload photos, we record your IP address, the approximate location it maps to (city level), and your device and browser. Only our verification team can see these, we use them to prevent fake and duplicate accounts, and we delete them after 180 days.',
          'Activity used to run the app, such as when you were last active (used for gentle reminders), notification preferences, when you’ve read a chat (shown to your match as “Read”), and whose profiles you’ve viewed (shown to Premium members as “Who viewed me”).',
          'If you turn on active status (off by default), when you were last active in the app, shown to your matches as “Active now” or “Active in the last hour”. Turning it off clears it.',
          'Reservation details you choose to share on a date plan (time, party size, name and confirmation number), visible only to you and your match.',
          'Screenshot events, where your device lets us detect them: who took one, on which screen, and when.',
          'Campaign details from the link that brought you to our website (such as utm tags, and whether you came from a Google, Meta or TikTok ad), saved with your waitlist signup.',
          'Error reports when something breaks on our servers: the page, the error message and the time. These don’t include your messages.',
          'If you allow notifications in the ScoreDate app, a push token from Apple or Google so we can deliver them.',
          'Purchase records from Apple, Google and RevenueCat: product, price, store and renewal status. We never see your card number.',
          'Event ticket purchases through Stripe: the event, amount, date and any refund. Stripe handles your card and billing details; we never see your full card number.',
        ] },
      ] },
      { id: 'sensitive', h: 'Sensitive information', body: [
        'Some of what you share is sensitive under privacy laws and Apple’s rules. We use it only for the purpose listed, never for advertising, and we never sell or share it with advertisers.',
        { ul: [
          '**Religion and political views** (optional): shown on your profile if you add them, and used for the “This matters to me” filter if you turn it on. Remove them any time.',
          '**Who you want to date** (which can reveal your sexual orientation): used to show you, and show you to, the people you want to meet.',
          '**Face data** from the selfie check: used only to verify your identity and that your photos are you. See the [Biometric Data Policy](/legal/biometric).',
          '**Credit band**: shown on your profile and used for matching. We never receive or store your exact score or credit report.',
        ] },
        'By adding these details you consent to this use. You can withdraw consent by removing the detail, or for face data and your band, by deleting your account.',
      ] },
      { id: 'use', h: 'How we use it', body: [
        { ul: [
          'To run ScoreDate: create your account, verify you, build your Daily Drop, deliver messages, and process memberships.',
          'To keep members safe: detect fake accounts and scams, automatically flag chat messages that look like scams or harassment and show a warning, review reports and screenshot activity, enforce our Guidelines, and respond to legal requests. These automated flags never suspend anyone on their own; a person on our team decides.',
          'To show compatibility: compare your blind-round answers with a match’s to show a for-fun percentage to the two of you.',
          'To improve your Daily Drop: we look at which bands you actually like, chat with and want to see again, and give a small boost to similar people. Your gender preferences and blocks always apply, and nobody else sees this.',
          'To fix problems: use error reports to find and repair bugs.',
          'To communicate: account emails, notifications you’ve turned on, and occasional updates you can unsubscribe from.',
          'To improve ScoreDate: understand which features help people meet, in aggregate.',
          'To comply with law and protect our rights.',
        ] },
      ] },
      { id: 'share', h: 'Who we share it with', body: [
        '**Other members** see your profile. They see your band, not your score.',
        '**Service providers** who process data for us under contract and only on our instructions:',
        { ul: [
          'identity verification (ID and selfie checks);',
          'credit data (soft-inquiry band and trend);',
          'Amazon Web Services (photo matching);',
          'Supabase and Vercel (hosting and databases, in the United States, and anonymous page-speed measurements);',
          'Backblaze, with GitHub running the backup job (encrypted off-site backups of our database and photos; they’re encrypted before they leave our systems, so neither can read them);',
          'Cloudflare Turnstile (a bot check on our waitlist and sign-up forms; it sees your browser, device and IP address to tell people from bots);',
          'Resend (all ScoreDate emails, including sign-in, confirmation and password-reset emails), Google Firebase Cloud Messaging and Apple Push Notification service (app notifications), and web push services operated by your browser or phone maker;',
          'Google Maps Platform (address search, maps, and place photos, hours and links for date spots, loaded from Google when you view them);',
          'Apple, Google and RevenueCat (subscriptions and purchases);',
          'Stripe (payments for event tickets; Stripe receives your email, card and billing details and uses them under its own privacy policy, including to prevent fraud);',
          'CARTO and OpenStreetMap (map tiles; they see that a map was loaded, not who you are);',
          'Shown (website metrics on our public waitlist pages only, never in the app or your account).',
          'Anthropic (AI conversation ideas, only if you and the other member both turn them on: first names, prompts, NYC spots, song, job and neighborhood are sent to write suggestions; never your credit band, messages, photos or contact details, and not used to train AI models).',
        ] },
        '**Advertising partners:** on our public website only (never in the app or your account), Meta (the Meta Pixel and Conversions API) and Google (the Google tag and Google Analytics) receive your visit, your browser and device details, your IP address and, when you join the waitlist, a scrambled (hashed) copy of your email, so we can measure which ads work and show ads to people likely to be interested. Under some state laws this counts as “sharing” for targeted advertising. We never send them your credit band, verification results, profile or messages. Opt out at [Your Privacy Choices](/legal/choices); we also honor Global Privacy Control. Meta and Google use this data under their own privacy policies.',
        '**Legal and safety:** when required by law, or when we believe in good faith it’s necessary to prevent harm or fraud.',
        '**Business changes:** if ScoreDate is involved in a merger or sale, data may transfer under this policy.',
        'We do not sell personal information for money.',
      ] },
      { id: 'retention', h: 'How long we keep it', body: [
        { ul: [
          'Account data: while your account is open. When you delete your account, your profile disappears immediately and the rest is erased within 30 days, except what we must keep for safety, fraud prevention, legal or tax reasons.',
          'Biometric data held by our partners: deleted within 30 days of verification, or sooner when you delete your account.',
          'Notifications: removed after 90 days.',
          'Server error reports: deleted after 30 days.',
          'Backups: encrypted copies of our database and photos, kept off-site so we can recover from an outage, are deleted after 28 days. Data you delete leaves our backups within that time.',
          'Verification security signals (IP address, approximate location, device): deleted after 180 days.',
          'Profile views and screenshot events: kept while your account is open, and erased with it.',
          'Chat photos and message reactions: kept with the conversation, and erased when your account is deleted.',
          'Event check-ins, hearts and hellos: kept with the event’s history, and erased when your account is deleted.',
          'Applications (including the photo): until you ask us to remove them, or we close applications.',
        ] },
      ] },
      { id: 'rights', h: 'Your rights and choices', body: [
        'Depending on where you live (including California, Colorado, Connecticut, Virginia and other states), you may have the right to access, correct, delete or get a copy of your personal information, and to opt out of sale, sharing or targeted advertising. ScoreDate doesn’t sell personal information. To opt out of the ad measurement on our website (“sharing” under some state laws), use the switch on [Your Privacy Choices](/legal/choices). We honor Global Privacy Control signals.',
        'You can download a copy of your data any time in **Settings → Your data → Download my data**.',
        'We won’t treat you differently for exercising your rights.',
      ] },
      { id: 'security', h: 'Security', body: [
        'We use encryption in transit, row-level access controls on our database, encrypted secrets, and least-privilege staff access. Staff actions on member accounts are logged. No system is perfect; if we ever learn of a breach affecting you, we’ll notify you as the law requires.',
      ] },
      { id: 'age', h: 'Age', body: [
        'ScoreDate is for adults 25 and older. We don’t knowingly collect information from anyone under 18. If you believe a minor has joined, tell us at support@scoredate.app and we’ll remove the account.',
      ] },
      { id: 'changes', h: 'Changes', body: [
        'We’ll post updates here and tell you about material changes by email or in the app before they take effect.',
      ] },
      { id: 'contact', h: 'Contact', body: [
        `Questions or requests: privacy@scoredate.app or ${COMPANY}, Attn: Privacy, ${ADDRESS}.`,
      ] },
    ],
  },

  choices: {
    title: 'Your Privacy Choices', eyebrow: 'Legal', updated: UPDATED, draft: DRAFT,
    summary: 'Every control you have over your data, and how to use it.',
    sections: [
      { id: 'sell', h: 'Opt out of sale and sharing', body: [
        'ScoreDate does not sell personal information. On our public website (never inside the app), we use the Meta Pixel, Meta’s Conversions API, the Google tag and Google Analytics to measure whether our ads bring people to the waitlist and how visitors use the site. Some state laws call this “sharing” for targeted advertising. Use the switch above to opt out on this browser. We never share your credit band, verification results, profile or messages with advertisers.',
      ] },
      { id: 'in-app', h: 'Controls in the app', body: [
        { ul: [
          '**Delete your account:** Settings → Delete account. Your profile disappears immediately; everything else is erased within 30 days.',
          '**Pause or Taken:** hide from matching without deleting anything.',
          '**Email:** choose which emails you get in Settings, or use the unsubscribe link in any email.',
          '**Notifications:** turn push on or off per device, choose categories, and keep quiet hours on.',
          '**Member map:** Settings → Privacy → leave me off the member map.',
          '**Religion and politics:** add, change or remove them on your profile, and turn the “This matters to me” filter on or off.',
          '**At events:** tap “Hide me” on an event to leave Who’s going and Who’s here for that event.',
          '**Download your data:** Settings → Your data → Download my data.',
          '**Block and report:** from any profile or chat.',
        ] },
      ] },
      { id: 'requests', h: 'Access, correction, deletion and copies', body: [
        'Email **privacy@scoredate.app** from the address on your account and tell us what you’d like:',
        { ul: [
          'a copy of the personal information we hold about you;',
          'corrections to anything inaccurate;',
          'deletion of your information (or use Settings → Delete account);',
          'information about how we use and share your data.',
        ] },
        'We’ll confirm we received it, may ask you to verify your identity, and respond within 30 days (45 where state law allows). An authorized agent can make a request for you with your signed permission. If we decline a request, you can appeal by replying to our decision.',
      ] },
      { id: 'gpc', h: 'Global Privacy Control', body: [
        'If your browser sends a Global Privacy Control signal, we treat it as a request to opt out of sale and sharing: ad tags don’t load and we don’t send your signup to Meta.',
      ] },
      { id: 'more', h: 'More', body: [
        'Read the full [Privacy Policy](/legal/privacy), the [Cookie Notice](/legal/cookies) and the [Biometric Data Policy](/legal/biometric).',
      ] },
    ],
  },

  cookies: {
    title: 'Cookie Notice', eyebrow: 'Legal', updated: UPDATED, draft: DRAFT,
    summary: 'A short list, because we only use the cookies ScoreDate actually needs.',
    sections: [
      { id: 'what', h: 'The cookies we use', body: [
        'These are first-party cookies set by scoredate.app. On our public website we also use advertising cookies from Meta and Google (listed below), unless you opt out at [Your Privacy Choices](/legal/choices). None of them run inside the ScoreDate app.',
        { ul: [
          '**Sign-in** (Supabase auth): keeps you signed in. Essential.',
          '**score_theme:** remembers light, dark or system theme. Up to 1 year.',
          '**score_vid / score_sid:** a random visitor ID (1 year) and session ID (30 minutes) so we can count visits and see which pages help. They’re not linked to your name unless you sign in.',
          '**score_seen:** limits how often we update your “last active” time. 1 hour.',
          '**score_ref:** remembers a friend’s invite link so they get credit if you join. 30 days.',
          '**score_invite:** holds an invite code while you sign up. Until you finish.',
          '**score_attr:** remembers which campaign link first brought you here, so we know which ads work. 90 days.',
          '**score_ads:** remembers if you opted out of ad measurement. 2 years.',
          '**Meta (_fbp, _fbc) and Google (_gcl_au and similar):** advertising cookies on our public website only, used to measure our ads. Up to 90 days. Not set if you opt out or send Global Privacy Control.',
        ] },
      ] },
      { id: 'storage', h: 'Other browser storage', body: [
        'If you turn on notifications, your browser stores a push subscription and a small service worker so notifications can arrive. We also remember if you dismissed the notifications prompt. Turning notifications off in Settings removes the subscription.',
      ] },
      { id: 'control', h: 'Your control', body: [
        'You can block or delete cookies in your browser settings. Blocking sign-in cookies will sign you out; blocking the others only resets your theme and counts you as a new visitor.',
      ] },
    ],
  },

  community: {
    title: 'Community Guidelines', eyebrow: 'Trust & safety', updated: UPDATED,
    summary: 'ScoreDate works because everyone here is who they say they are and treats each other well. These are the rules every member agrees to.',
    sections: [
      { id: 'real', h: 'Be real', body: [
        'Use your real first name, recent photos that clearly show you, and an honest profile. Your identity is verified, so everything else, including your band, should be true too. No group photos as your first picture, no filters that change how you look, no photos of anyone else.',
      ] },
      { id: 'respect', h: 'Be respectful', body: [
        'Treat people the way you’d want to be treated at a dinner party. No harassment, insults, threats, or pressure. If someone isn’t interested or stops replying, let it go. A short, kind “not a match” message is always better than silence or persistence.',
      ] },
      { id: 'money', h: 'Never ask for money', body: [
        'Asking any member for money, gifts, crypto, investments, loans, or financial account details gets you removed immediately. A verified band is not a reason to trust a financial request. If anyone asks, report them, even if the story sounds real.',
      ] },
      { id: 'consent', h: 'Consent, always', body: [
        'No unsolicited sexual messages or images, ever. Consent is ongoing and can be withdrawn at any time, in messages and in person.',
      ] },
      { id: 'private', h: 'Keep it private', body: [
        'Don’t screenshot or share another member’s band, profile, messages or photos outside ScoreDate. Don’t try to find someone’s home, workplace or social accounts without their permission.',
      ] },
      { id: 'no-selling', h: 'No selling or recruiting', body: [
        'ScoreDate isn’t for promoting a business, selling products or services, recruiting for anything, or sending people to other apps or sites for money.',
      ] },
      { id: 'illegal', h: 'Nothing hateful, violent or illegal', body: [
        'No hate speech or discrimination based on race, ethnicity, religion, disability, gender, gender identity or sexual orientation. No violence, threats, weapons, drugs, or anything illegal.',
      ] },
      { id: 'age', h: '25 and older', body: [
        'Every member must be at least 25. Report anyone you believe is younger.',
      ] },
      { id: 'one', h: 'One account, honest status', body: [
        'One account per person. If you start a relationship, switch to Paused or Taken so others aren’t waiting on you.',
      ] },
      { id: 'enforce', h: 'What happens if someone breaks the rules', body: [
        'Our team reviews every report, usually within 24 hours, and anything involving money or harassment first. Depending on what happened, we may warn, suspend or remove a member, and we cooperate with law enforcement. The person you report never learns it was you, and once you report or block someone they can no longer see or message you.',
        'Report from any profile or chat, or see the [Safety Center](/safety#report).',
      ] },
    ],
  },

  age: {
    title: 'Age Requirements and Content', eyebrow: 'Trust & safety', updated: UPDATED,
    summary: 'ScoreDate is a dating app for adults 25 and older. Here is how we keep it that way and what members can expect to see.',
    sections: [
      { id: 'who', h: 'Who ScoreDate is for', body: [
        'ScoreDate is an invite-only dating app for adults **25 and older**. It is not intended for, and may not be used by, anyone younger than 25. It is never directed at children, and no one under 13 may create an account or give us information.',
      ] },
      { id: 'how', h: 'How we check age', body: [
        { ul: [
          '**At sign-up:** every member enters their birth year. Anyone younger than 25 can’t continue, and our database refuses any profile with an under-25 birth year.',
          '**Government ID check:** before a member can see matches or message anyone, they verify their identity with a government-issued photo ID and a live selfie through our identity verification partner. If the birthdate on the ID shows the person is younger than 25, the account is never approved automatically and goes to our team, who decline it.',
          '**Ongoing:** members can report anyone they believe is underage from any profile or chat, and our team reviews reports, usually within 24 hours. Accounts found to belong to anyone under 25 are removed.',
        ] },
      ] },
      { id: 'children', h: 'Children’s privacy', body: [
        'We don’t knowingly collect personal information from children under 13, or from anyone under 18. If we learn that we have, we delete it and close the account. Parents or guardians who believe a minor has signed up can email support@scoredate.app and we’ll act right away.',
      ] },
      { id: 'content', h: 'What members can see and do', body: [
        'ScoreDate is a dating service, so it includes:',
        { ul: [
          'profiles with photos, written prompts and short videos created by other members;',
          'private messaging, voice notes and photos shared between matched members;',
          'date planning, member events and conversations about relationships and personal finances.',
        ] },
        'Our [Community Guidelines](/legal/community) prohibit nudity, sexual content, unsolicited sexual messages, harassment, hate speech, violence, drugs and requests for money. There is no gambling, and there are no ads inside the app.',
      ] },
      { id: 'safety', h: 'Safety and moderation', body: [
        { ul: [
          'every member’s identity is verified, and profile photos are checked against their selfie;',
          'members can block and report anyone from any profile or chat, and blocked members can no longer see or message them;',
          'automatic checks flag messages that ask for money or try to move the conversation off ScoreDate;',
          'our team reviews reports and removes members who break the rules, and we cooperate with law enforcement.',
        ] },
        'More in our [Safety Center](/safety), [Terms of Service](/legal/terms) and [Privacy Policy](/legal/privacy).',
      ] },
      { id: 'contact', h: 'Contact', body: [
        `${COMPANY}, ${ADDRESS}. Email support@scoredate.app.`,
      ] },
    ],
  },

  accessibility: {
    title: 'Accessibility', eyebrow: 'ScoreDate', updated: UPDATED,
    summary: 'We want everyone who is 25 or older to be able to use ScoreDate. Here is what works today, what we are improving, and how to reach us.',
    sections: [
      { id: 'today', h: 'What works today', body: [
        { ul: [
          '**Dark and light appearance:** ScoreDate is dark by default. Choose Light, or System to follow your phone, in Settings → Appearance.',
          '**Reduced motion:** if Reduce Motion is on in your phone’s settings, ScoreDate turns off its larger animations, including the welcome animation, the match celebration and the Spotlight effect.',
          '**Haptics you control:** vibration feedback can be turned off in Settings → Appearance.',
          '**Screen readers:** buttons and controls throughout the app are labeled for screen readers like VoiceOver, and we are adding labels where they are still missing.',
          '**Not color alone:** credit bands always show their name (Building, Solid, Strong, Elite), not just a color, and status is shown in words as well as with dots or colors.',
        ] },
      ] },
      { id: 'working-on', h: 'What we are working on', body: [
        { ul: [
          'text that grows with your phone’s text size setting;',
          'higher contrast for smaller text in the light appearance;',
          'full screen reader testing of sign-up, the Daily Drop, messaging and purchases;',
          'captions for member videos and transcripts for voice notes.',
        ] },
      ] },
      { id: 'help', h: 'Need help or found a problem?', body: [
        'If something in ScoreDate is hard to use with a screen reader, larger text or any other assistive technology, email support@scoredate.app with “Accessibility” in the subject. Tell us the screen and what happened, and we’ll help you directly and fix it. We aim to reply within two business days.',
      ] },
      { id: 'contact', h: 'Contact', body: [
        `${COMPANY}, ${ADDRESS}. Email support@scoredate.app.`,
      ] },
    ],
  },

  biometric: {
    title: 'Biometric Data Policy', eyebrow: 'Trust & safety', updated: UPDATED, draft: DRAFT,
    summary: 'We use face comparison for one reason: to confirm that you are you and that your photos show you. Here is exactly how.',
    sections: [
      { id: 'what', h: 'What we collect', body: [
        { ul: [
          '**Identity check:** our identity verification partner scans your government ID and a live selfie and compares the face geometry in each.',
          '**Photo check:** when you add profile photos, we compare each one with a live selfie using Amazon Rekognition to confirm the photos show you.',
        ] },
      ] },
      { id: 'why', h: 'Why', body: [
        'Only to confirm you are who you say you are and that your photos are really you. We never use face data for advertising, to identify you anywhere else, or to train models, and we never sell, lease, trade or profit from it.',
      ] },
      { id: 'where', h: 'Who holds it', body: [
        'ID images and the ID selfie are held by our identity verification partner, not by ScoreDate. The photo-check selfie is processed in memory and not stored. ScoreDate keeps only the results (approved, declined or needs review) and a similarity score for each profile photo.',
      ] },
      { id: 'retention', h: 'How long it’s kept', body: [
        'Biometric data held by our partners is permanently destroyed within 30 days after verification is complete, immediately when you delete your account, and in all cases no later than the law allows (including no later than three years after your last interaction with ScoreDate where Illinois law applies).',
      ] },
      { id: 'consent', h: 'Your consent', body: [
        'We ask for your written consent before any face comparison, and we keep a record of it. You can withdraw consent at any time by deleting your account. Without it, we can’t verify you, so you can’t match or message.',
      ] },
      { id: 'security', h: 'Security', body: [
        'Biometric data is protected with at least the same care we use for our most sensitive information: encrypted in transit and at rest, with access limited to the systems that perform the check.',
      ] },
      { id: 'contact', h: 'Questions', body: [
        `privacy@scoredate.app · ${COMPANY}, ${ADDRESS}.`,
      ] },
    ],
  },
};
