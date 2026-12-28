// The User Agreement and Privacy Policy, shown at sign-up and at /terms and /privacy.
//
// Have a lawyer review the text before launch.
// Changing LEGAL_VERSION asks every user to agree again at their next visit, so
// change it for real changes to the text and not for typos.

export const LEGAL_VERSION = '2026-12-26'
const EFFECTIVE = 'December 26, 2026'

const OPERATOR = 'Areteon Labs LLC'
const CONTACT = 'hello@areteonlabs.io'
const ADDRESS = '2020 Cortez Avenue, Vero Beach, FL 32960'
const STATE = 'Florida'

// Sections are [heading, ...blocks]; a block is a paragraph, or an array of bullet points.
export const DOCS = {
  terms: {
    title: 'User Agreement',
    intro: `Effective ${EFFECTIVE}. This agreement is between you and ${OPERATOR} ("we", "us"), and covers your use of 1000 Realities (the "App") on the web and in app stores. By entering the iPhone or iPad app from its home page, or by ticking the box and creating an account, you agree to it. If you don't agree, don't use the App.`,
    sections: [
      ['1. Who can use the App', 'You must be at least 18 years old and able to enter into a contract. If you use the App for an organization, you confirm that you may accept this agreement for it.'],
      ['2. Your account', 'You sign in with a one-time code or link sent to your email. Keep access to that email secure, because anyone who can read it can sign in as you. Tell us promptly if you think someone else has used your account. You can delete your account in the App at any time.'],
      ['3. Your license to use the App', 'We grant you a personal, limited, non-exclusive, non-transferable, revocable license to use the App for your own personal or internal business purposes, as long as you follow this agreement. The App is licensed to you, not sold.'],
      ['4. Our intellectual property', 'We and our licensors own the App and everything in it, including its software, source code, simulation models, scenario and event library, map layouts, visual designs, text, graphics, name and logo. These are protected by copyright, trademark, trade secret and other laws. Except for the license in section 3, you receive no rights in them.'],
      ['5. What you may not do', 'You agree not to, and not to help anyone else to:', [
        'copy, modify, distribute, sell, rent, sublicense or make derivative works of the App;',
        'reverse engineer, decompile or try to extract the source code, models or event library, except where the law allows this despite this restriction;',
        'use the App, or anything extracted from it, to build a competing product or to train an AI model;',
        'scrape the App or access it by automated means without our written permission;',
        'remove or hide any copyright, trademark or other notice;',
        'use our name, logo or designs without our written permission;',
        'bypass usage limits or security, disrupt the App, or use it to break the law or harm others.',
      ]],
      ['6. Your content', 'You own the descriptions, names, notes and plans you enter. You give us permission to process them only as needed to provide the App to you. You may use, share and publish the scenarios you create and screenshots of them, including at work, as long as you don\'t present the App itself as yours. You are responsible for having the right to enter what you enter.'],
      ['7. Feedback', 'If you send us ideas or suggestions, we may use them without restriction and without owing you anything.'],
      ['8. AI features', 'If you choose "Read my scenario" and give permission, your scenario\'s name and description are sent to Anthropic, whose AI model reads it. AI results can be wrong or incomplete. Check them before you rely on them.'],
      ['9. Not professional advice', 'The App is a tool for exploration and entertainment. Its realities, probabilities and plans are simulations, not predictions. Nothing in it is financial, legal, medical, psychological or other professional advice. Decisions you make are your own, and you should consult a qualified professional about important ones.'],
      ['10. Paid features', 'If we offer paid features, we will show the price and terms before you buy. Purchases made through an app store are billed by that store, and its payment, renewal, cancellation and refund rules apply.'],
      ['11. Ending this agreement', 'You can stop using the App and delete your account at any time. We may suspend or end your access if you break this agreement, if the law requires it, or if we stop offering the App. Sections 4, 5, 7, 9 and 12 to 16 continue after it ends.'],
      ['12. No warranties', 'To the fullest extent the law allows, the App is provided "as is" and "as available", without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose and non-infringement. We don\'t promise that it will be uninterrupted, error-free or accurate.'],
      ['13. Limit of liability', 'To the fullest extent the law allows, we are not liable for indirect, incidental, special, consequential or punitive damages, or for lost profits, data or opportunities. Our total liability for all claims about the App is limited to the greater of what you paid us in the 12 months before the claim and US $50. Some places don\'t allow these limits, so they may not all apply to you.'],
      ['14. Copyright complaints', `If you believe something in the App infringes your copyright, write to ${CONTACT}. Describe the work, where the material appears and how to reach you, and include a statement, made in good faith and under penalty of perjury, that you are entitled to complain.`],
      ['15. Apple App Store', 'If you got the App from Apple\'s App Store, these terms also apply:', [
        'This agreement is between you and us, not Apple. We, not Apple, are responsible for the App and its content.',
        'Your license is limited to using the App on Apple-branded products that you own or control, as the App Store\'s Usage Rules permit, including through Family Sharing or volume purchasing.',
        'Apple has no obligation to provide maintenance or support for the App.',
        'If the App fails to meet any warranty that applies, you may notify Apple, and Apple will refund the purchase price, if any. To the fullest extent the law allows, Apple has no other warranty obligation.',
        'We, not Apple, are responsible for any claims about the App, including product liability, legal or regulatory compliance, consumer protection and privacy claims, and claims that the App infringes someone\'s intellectual property.',
        'You confirm that you are not in a country under a US government embargo or designated as a "terrorist supporting" country, and that you are not on a US government list of prohibited or restricted parties.',
        'You must follow any third-party terms that apply when you use the App, such as your wireless data agreement.',
        'Apple and its subsidiaries are third-party beneficiaries of this agreement and may enforce it against you once you accept it.',
      ]],
      ['16. Law and changes', `The laws of the State of ${STATE}, USA, govern this agreement, without regard to conflict-of-law rules, and disputes will be heard in the courts located there. Consumer protections that apply where you live still apply. If we make a material change, we will ask you to agree to the new version before you continue. If part of this agreement can't be enforced, the rest still applies.`],
      ['17. Contact', `${OPERATOR}, ${ADDRESS}. Email: ${CONTACT}.`],
    ],
  },
  support: {
    title: 'Help and support',
    intro: `Questions, problems or ideas: email ${CONTACT} and tell us what you were doing, what you expected and what happened. A screenshot helps.`,
    sections: [
      ['Signing in', [
        'Enter your email, and we send you a one-time code and a sign-in link. Use either one, once. There is no password.',
        'No email? Check your spam folder, wait a minute and ask for a new code. Codes expire after a short time.',
        'The link opens the website. In the iPhone app, type the code instead.',
      ]],
      ['Using the App without an account', 'You can explore the map and save realities and plans without signing up. In the iPhone and iPad app you can also track plans in the workspace. Your work stays on that device only, and clearing the browser\'s data or deleting the app removes it. An account keeps it on all your devices and lets you have more than one environment. When you sign up, your map goes into your new account.'],
      ['Your environments', 'An environment is one scenario with its settings, saved realities and plans. While you are signed in, changes save to your account on their own, and you can open them on any device. Open the account panel to rename, open, copy or delete them.'],
      ['Read my scenario', 'This sends your scenario name and description to Anthropic\'s Claude AI, which suggests options, fixed moments, pressures and the best layout. The App asks your permission the first time. There is a daily limit on readings; the free reader keeps working without it. To withdraw permission, open the account panel and choose Stop sending descriptions to Claude.'],
      ['Deleting your account', 'Open the account panel and choose Delete account. This removes your account and all your environments for good, on every device. If you can\'t sign in, email us from the address you used and we will delete it for you.'],
      ['Purchases', 'Purchases made through the App Store are billed by Apple. To ask for a refund, use reportaproblem.apple.com. Apple decides App Store refunds.'],
      ['Contact', `${OPERATOR}, ${ADDRESS}. Email: ${CONTACT}.`],
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    intro: `Effective ${EFFECTIVE}. This policy explains what 1000 Realities (the "App"), run by ${OPERATOR} ("we", "us"), collects, why, and what you can do about it.`,
    sections: [
      ['1. The short version', [
        'You can try the App without an account. Your work then stays in your browser, and we don\'t collect your email address.',
        'If you sign up, we collect your email address so you can sign in.',
        'With an account, your scenarios, saved realities and plans are saved to it, so you can open them on any device.',
        'If you press "Read my scenario" and give permission, your scenario\'s name and description are sent to Anthropic\'s AI to be read.',
        'We don\'t sell your data, show ads or track you across other apps and websites.',
      ]],
      ['2. What we collect', [
        'Account details: your email address, when you signed up and last signed in, and which version of our agreements you accepted and when.',
        'What you create, once you have an account: your environments, including scenario names and descriptions, variables, settings, saved realities, notes and plans.',
        'Scenario names and descriptions you send for an AI reading: only when you press "Read my scenario" and give permission.',
        'Technical data: your IP address, browser type and request times, recorded by our hosting and sign-in providers to run and protect the service. We also use your IP address to limit the number of daily AI readings.',
      ]],
      ['3. What is kept on your device', 'Your browser\'s storage holds a copy of what you\'re working on, past AI readings, display settings and the data that keeps you signed in. Signing out removes your work from the device. If you use the App without an account, this is the only copy, it stays until you clear your browser\'s data, and anyone who uses the same browser profile may be able to see it. If you sign up, it is saved to your account.'],
      ['4. How we use it', 'We use this data to sign you in, save your work, provide the features you ask for, keep the App secure, prevent abuse, answer you, and meet legal duties. Where the law requires a legal basis, we rely on our contract with you, our legitimate interest in keeping the App secure, your consent for AI readings, and legal obligations.'],
      ['5. Who processes it for us', 'We share data only with the companies that help us run the App, and only for that purpose:', [
        'Supabase: accounts, sign-in and the database that holds your environments (hosted in the United States).',
        'Vercel: website hosting.',
        'Anthropic: reads the scenario name and description you send with "Read my scenario". Your email address is not included.',
        'An email delivery provider: sends your sign-in codes and links.',
      ], 'We may also disclose data if the law requires it, to protect people\'s rights or safety, or as part of a sale or merger of the business, in which case this policy continues to protect it.'],
      ['6. AI readings', 'The first time you press "Read my scenario", the App asks your permission before sending anything. With your permission, it sends the scenario name and description to Anthropic. You can withdraw permission at any time in the account panel (Stop sending descriptions to Claude). Without an account, permission lasts until you close the tab. You can use the rest of the App without it. Please leave out names, health details and anything else you would not want to share. Our server may hold a recent reading in temporary memory so that the same text isn\'t read twice. Anthropic handles the text under its own commercial terms and retention periods.'],
      ['7. How long we keep it', 'We keep your account details and environments until you delete them. You can delete a single environment at any time. Deleting your account removes your email address, environments and agreement records from our live database. Backups and provider logs expire on their own schedules. We may keep what the law requires us to keep.'],
      ['8. Your choices and rights', `You can delete your account in the App: open your environments, then choose Delete account. Depending on where you live, you may also have the right to access, correct, export or delete your data, to object to or restrict its use, to withdraw consent, and to complain to a data protection authority. Write to ${CONTACT} and we will answer within the time the law requires. We won't treat you differently for using these rights.`],
      ['9. Children', 'The App is for people aged 18 and over. We don\'t knowingly collect data from children. If you think a child has given us data, tell us and we will delete it.'],
      ['10. Security and location', 'We use encryption in transit, access controls and one-time sign-in instead of passwords. No system is perfectly secure. Your data is processed in the United States and wherever our providers operate.'],
      ['11. Changes', 'If we make a material change, we will update the date above and ask you to agree again before you continue.'],
      ['12. Contact', `${OPERATOR}, ${ADDRESS}. Email: ${CONTACT}.`],
    ],
  },
}
