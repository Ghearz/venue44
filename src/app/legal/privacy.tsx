import { Legal } from '../../ui/legal';
export default function Privacy() { return <Legal title="Privacy" parts={[
  ['What we collect', ['Your email address, and your name and phone number if you give them.', 'Your events, checklists, quote requests, messages, reviews, orders and delivery addresses.', 'For businesses: your profile, photos, Texas taxpayer number and insurance certificate.', 'Files you upload for printing.']],
  ['What we use it for', ['To run your account, match your requests with businesses that fit, take payments, deliver orders, and keep the site safe. We do not sell your information, and we do not use it to track you across other apps or sites.']],
  ['Who sees it', ['A business you ask for a quote sees your first name and the request. It sees your email and phone number only after you accept its quote. A rental shop sees your address and phone number only after it accepts your booking.', 'Stripe handles cards and bank details. We never see your full card number. Our hosting, database, email and printing companies handle information only to do their jobs for us.', 'Certificates and artwork are seen only by you and Venue 44 staff.']],
  ['How long we keep it', ['Until you delete your account. Order records stay without your name, address or phone number, for as long as tax law requires.']],
  ['Your choices', ['You can see and change your details, or delete your account, on the Account page. Texas law gives you the right to ask for a copy of your information or to correct it.']],
  ['Cookies', ['We use one cookie, to keep you signed in. There are no advertising cookies.']],
  ['Children', ['Venue 44 is for people 18 and older.']],
]} />; }
