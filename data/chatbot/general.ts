import type { EnrollmentSettings } from "@/data/programs";
import type { KnowledgeChunk } from "@/types/chatbot";
import { backedByImta, founder } from "@/data/about";
import { pricingDetails } from "@/data/enrollment";
import { responsibleAi } from "@/data/explore";
import { certificateRule, flagship } from "@/data/flagship";
import { whyNow } from "@/data/home";
import { paidToolsNote } from "@/data/courses";
import { site } from "@/data/site";
import { forCompanies } from "@/data/teams";

/**
 * Hand-written questions for the chatbot. Answers reuse the site's own copy
 * where it exists. Rules: nothing that is not on the website or in the code,
 * no account numbers, links with tokens, codes, seat counts or staff details.
 * Where IMTA has not decided yet, the answer says so instead of guessing.
 */
const email = site.contactEmail;
const ask = `For this, email ${email}.`;

export function generalKnowledge(settings: EnrollmentSettings): KnowledgeChunk[] {
  const qa = (id: string, category: KnowledgeChunk["category"], title: string, url: string, text: string, questions: string[], live = false): KnowledgeChunk => ({ id, category, title, url, questions, text, live });

  return [
    // ── About ──────────────────────────────────────────────────────────────
    qa("about-institute", "about", "What is IMTA AI Institute", "/about",
      `${site.name}: ${site.tagline} ${site.description} It offers 10 live online courses for individuals, the AI & Tech Foundations for Students program, and private AI for Business training for companies.`,
      ["What is IMTA AI Institute?", "Tell me about your institute", "What do you do?", "What services do you offer?", "IMTA kya hai?", "Aap log kya karte hain?", "Institute ke baare mein batayein", "آئی ایم ٹی اے اے آئی انسٹیٹیوٹ کیا ہے؟"]),
    qa("about-imta", "about", "IMTA, the parent company", "/about",
      `${backedByImta.body.before}IMTA${backedByImta.body.after} IMTA's website: ${site.parent.url}`,
      ["Who is behind IMTA AI Institute?", "What is IMTA company?", "Is this a real company?", "Is IMTA AI Institute legit or a scam?", "Peeche kaun si company hai?", "Kya yeh asli institute hai ya fraud?", "Can I trust you?", "Bharosa kaise karun?"]),
    qa("about-founder", "about", "Founder", "/about",
      `${founder.name} is ${founder.title}. ${founder.bio}`,
      ["Who is the founder?", "Who is the CEO of IMTA?", "Who is Ayyan Ali Siddiqui?", "Founder kaun hai?", "Owner kaun hai?", "بانی کون ہے؟"]),
    qa("about-instructors", "about", "Instructors", "/about",
      `Courses are taught live by people who build AI systems for real clients, so you learn what works in practice. Individual instructor names and profiles are not published on the website yet. ${ask}`,
      ["Who teaches the courses?", "Who are the instructors?", "Are teachers experienced?", "Teacher kaun hai?", "Kaun parhata hai?", "Instructor ka experience kya hai?"]),
    qa("about-location", "about", "Location and campus", "/about",
      `IMTA has teams in ${site.locations.join(", ")}. All individual courses are live online, so you can join from anywhere. Company training can be online or on-site. A street address is not published on the website.`,
      ["Where are you located?", "Do you have a campus?", "What is your office address?", "Are there in-person classes?", "Physical classes hoti hain?", "Office kahan hai?", "Karachi ya Lahore mein campus hai?", "Address kya hai?"]),
    qa("about-why-ai", "about", "Why learn AI now", "/",
      whyNow.cards.map((c) => `${c.title}: ${c.description}`).join(" "),
      ["Why should I learn AI?", "Will AI replace my job?", "Why not just watch YouTube tutorials?", "Can't I learn AI for free?", "AI kyun seekhna chahiye?", "Kya AI meri job le lega?", "YouTube se kyun na seekh lun?"]),
    qa("about-why-us", "about", "What makes IMTA AI Institute different", "/",
      `Every course is live, practical and built around real tasks, in small online classes, taught by people who build AI for real clients. You work on your own tasks and get live guidance and feedback. No coding is needed to start.`,
      ["Why choose IMTA?", "How are you different from other institutes?", "What makes your courses special?", "Aap ka course kyun lun?", "Doosron se kya farq hai?"]),
    qa("about-reviews", "about", "Reviews and results", "/",
      `The website does not publish student reviews or client case studies yet. IMTA AI Institute does not promise a specific result. You can look at the full curriculum and free examples first: /flagship#curriculum and /explore.`,
      ["Do you have reviews or testimonials?", "Any success stories?", "What do past students say?", "Students ke reviews dikhayein", "Kisi ka result hai?", "Which companies have you trained?"]),
    qa("support-contact", "support", "Contact", "/about",
      `Email ${email}. Facebook and Instagram: ${site.social.map((s) => `${s.label} ${s.url}`).join(" , ")}. The website does not publish a phone or WhatsApp number. Students who apply get messages by email and, once it is set up, WhatsApp.`,
      ["How can I contact you?", "What is your email?", "Do you have a phone number?", "WhatsApp number?", "Can I talk to a person?", "I want to speak to a human", "Rabta kaise karun?", "Number de dein", "Kisi se baat karni hai", "رابطہ کیسے کریں؟"]),
    qa("support-social", "support", "Social media", "/",
      site.social.map((s) => `${s.label}: ${s.url}`).join(" "),
      ["Are you on Instagram?", "Facebook page link", "Social media links", "Are you on LinkedIn or YouTube?", "Instagram ka link dein"]),

    // ── Learning ───────────────────────────────────────────────────────────
    qa("learn-no-code", "learning", "Coding and technical skills", "/faq",
      "No coding or technical skills are needed to start. AI for Professionals is built for non-technical professionals: if you can use email and a spreadsheet, you can do it. The one Intermediate course is AI Automation & Agents, and it uses no-code tools.",
      ["Do I need coding?", "Do I need a technical background?", "I'm not from IT, can I join?", "Do I need programming skills?", "Coding aani chahiye?", "Kya non-technical log kar sakte hain?", "Mujhe computer zyada nahi aata", "کیا کوڈنگ ضروری ہے؟"]),
    qa("learn-requirements", "learning", "Requirements to join", "/faq",
      "No coding is needed. Courses list a level: Beginner, All levels, Beginner to intermediate, or Intermediate (AI Automation & Agents). The students program needs proof that you are a student. The website does not set a degree or laptop requirement; live online classes need an internet connection, and you are told what to set up before Week 1.",
      ["What are the requirements?", "Who can apply?", "Is there an age limit?", "Do I need a laptop?", "Can I join from my phone?", "Do I need a degree?", "Eligibility kya hai?", "Laptop zaroori hai?", "Umar ki had hai?", "Mobile se kar sakta hun?"]),
    qa("learn-missed-session", "learning", "Missed sessions and recordings", "/faq",
      "Every session is recorded, and you can bring questions to the next live class. Recordings are for enrolled participants' own learning and must not be shared. The certificate needs attendance of at least 75% of the live sessions, so recordings do not replace attending.",
      ["What if I miss a session?", "Are classes recorded?", "Will I get recordings?", "Can I watch later?", "Class miss ho jaye to?", "Recording milegi?", "Kya recorded lectures hain?", "ریکارڈنگ ملے گی؟"]),
    qa("learn-live-or-recorded", "learning", "Live or self-paced", "/faq",
      "Courses are live and online in small, hands-on classes. They are not self-paced recorded courses, but sessions are recorded for enrolled participants.",
      ["Are classes live or recorded?", "Is it self-paced?", "Are classes online?", "How are classes delivered?", "Zoom par class hoti hai?", "Online hai ya physical?", "Live class hogi?"]),
    qa("learn-tools", "learning", "AI tools and extra costs", "/faq",
      `Most chat-assistant exercises work on the free versions of popular AI tools. ${paidToolsNote} You are told exactly what to set up before Week 1. Tools used include ChatGPT, Claude, Gemini, Copilot, Perplexity, Excel, Google Sheets, Zapier, Make and n8n, depending on the course.`,
      ["Which AI tools will I need?", "Do I need ChatGPT Plus?", "Do I have to pay for tools?", "Which tools will I learn?", "Kaun se tools chahiye?", "ChatGPT ka paid version lena hoga?", "Koi extra kharcha hai?"]),
    qa("learn-homework", "learning", "Hands-on work and the capstone", "/flagship",
      "Every session is hands-on and you bring your actual work tasks. AI for Professionals ends with a capstone: you design an AI workflow for your own role (session 10) and present it on demo day (session 12).",
      ["What is the capstone project?", "Is there a project?", "Is there homework or an exam?", "Practical work hota hai?", "Final project kya hai?", "Assignment milegi?"]),
    qa("learn-job-guarantee", "learning", "Jobs and guaranteed results", "/terms",
      "IMTA AI Institute cannot guarantee a job offer, interview outcome, promotion or business result. AI for Professionals includes AI interview preparation and mock interviews, and AI for Job Seekers focuses on interviews, resume and LinkedIn.",
      ["Will I get a job after the course?", "Do you guarantee a job?", "Do you offer internships or placement?", "Job milegi?", "Job guarantee hai?", "Placement dete hain?", "Kitna kamaunga?"]),
    qa("learn-language", "learning", "Language of classes", "/faq",
      `The language of instruction has not been announced on the website yet. ${ask}`,
      ["What language are classes in?", "Are classes in Urdu or English?", "Kya class Urdu mein hogi?", "Arabic mein class hai?", "Zuban kaun si hai?", "کلاس کس زبان میں ہوگی؟"]),
    qa("learn-class-size", "learning", "Class size and seats", "/flagship",
      "Classes are small so every participant gets hands-on attention. The number of seats is not published. If a program is full when you apply, you go on the waitlist and should not pay until you are contacted.",
      ["How many students in a class?", "How many seats are left?", "Is there a seat limit?", "Seats kitni hain?", "Class mein kitne log hote hain?", "Is the program full?"]),
    qa("learn-after-course", "learning", "What you keep after the course", "/flagship",
      `AI for Professionals includes: ${flagship.whatYouGet.items.join("; ")}. Materials are for your own learning and work; you may not resell or publish them. How long recordings stay available is not stated on the website.`,
      ["What do I get?", "Do I get lifetime access?", "Will I get notes and templates?", "Kya kya milega?", "Course ke baad material milega?", "How long do I have access?"]),

    // ── Certificate ────────────────────────────────────────────────────────
    qa("certificate-rules", "certificate", "How to earn the certificate", "/faq",
      certificateRule,
      ["Do I get a certificate?", "How do I earn the certificate?", "What attendance do I need?", "Can my certificate be verified?", "Can I add it to LinkedIn?", "Certificate milega?", "Certificate kaise milega?", "Kitni attendance chahiye?", "سرٹیفکیٹ ملے گا؟"]),
    qa("certificate-recognition", "certificate", "Certificate recognition", "/faq",
      `It is an IMTA AI Institute certificate of completion, with your name, a unique ID and a link anyone can use to verify it. The website does not claim accreditation by a university, HEC or another body, and no sample is published yet. ${ask}`,
      ["Is the certificate accredited?", "Is it HEC recognized?", "Is it internationally recognized?", "Can I see a sample certificate?", "Certificate ki value hai?", "HEC se manzoor hai?"]),
    qa("certificate-name", "certificate", "Name on the certificate", "/apply",
      `The full name you enter in the application is printed on your certificate, so write it as it should appear. To correct it, email ${email} with your application reference.`,
      ["What name goes on my certificate?", "Can I change my name on the certificate?", "Naam ghalat likh diya", "I misspelled my name"]),

    // ── Prices not set ─────────────────────────────────────────────────────
    qa("pricing-refund", "pricing", "Refunds", "/terms",
      pricingDetails.refundPolicy ?? `The refund policy has not been published on the website yet, so please ask before you pay: ${email}.`,
      ["What is your refund policy?", "Can I get my money back?", "Can I cancel?", "Refund milega?", "Paise wapas honge?", "Cancel karna hai", "I want a refund", "رقم واپس ملے گی؟"]),
    qa("pricing-instalments", "pricing", "Instalments", "/faq",
      pricingDetails.instalments ?? `No instalment plan is published on the website. Ask before you apply: ${email}.`,
      ["Can I pay in instalments?", "Is there a payment plan?", "Qiston mein de sakta hun?", "Installment ki sahulat hai?", "Half payment now, half later?", "قسطوں میں ادائیگی ہو سکتی ہے؟"]),
    qa("pricing-codes", "pricing", "Group and referral codes", "/apply",
      "If you have a group or referral code, enter it in the application form: your price updates if the code is valid for your program. Codes can only lower the price. The chatbot cannot give out codes.",
      ["Do you have a discount code?", "I have a promo code", "Where do I enter my referral code?", "Can I get a discount?", "Discount milega?", "Kuch kam karein", "Referral code kahan lagana hai?", "My code is not working"]),
    qa("pricing-group", "pricing", "Group and company pricing", "/for-teams",
      "Groups and companies can enroll together or book a private program. Ask for a quote at /for-teams#inquiry.",
      ["Do you offer group pricing?", "Is there a corporate discount?", "We are 5 friends, is there a group discount?", "Group discount hai?", "Company ke liye price kya hai?", "How much is team training?"]),
    qa("pricing-hidden-costs", "pricing", "Free trial and free content", "/explore",
      "There is no free trial published. Free, no sign-up examples of using AI and a 4-question course finder are on /explore.",
      ["Is there a free trial?", "Is there a free course?", "Can I attend a demo class?", "Free class hai?", "Demo class milegi?", "Muft course hai?"]),

    // ── Apply ──────────────────────────────────────────────────────────────
    qa("apply-how", "apply", "How to apply", "/apply",
      "Go to /apply, choose AI for Professionals or AI & Tech Foundations for Students, fill in your details, check the price, accept the Terms and Privacy Policy and submit. You get a reference and a payment page straight away. Other courses: open the course page and join the waitlist or apply there.",
      ["How do I apply?", "How do I enroll?", "How can I register?", "How to join the course?", "Admission kaise lun?", "Apply kaise karun?", "Register kaise karna hai?", "Daakhla kaise hoga?", "داخلہ کیسے لیں؟"]),
    qa("apply-details", "apply", "What the application asks for", "/apply",
      "Full name (printed on the certificate), email, WhatsApp number and country. Professionals also choose what best describes them, and may add a role or company. Students add their university and, without a university email, a student ID. Optional: a group or referral code and how you heard about us.",
      ["What information do I need to apply?", "What documents do I need?", "Why do you need my WhatsApp number?", "Apply karne ke liye kya chahiye?", "Kaun se documents chahiye?", "Do I need CNIC?"]),
    qa("apply-after", "apply", "What happens after applying", "/apply",
      `You get a reference and a payment page. After payment is verified, your seat is confirmed and you get a private welcome page link with class links, schedule and setup steps. An unpaid seat is held for ${settings.paymentExpiryHours} hours, with two reminders before the hold ends. After that the application expires and is deleted.`,
      ["What happens after I apply?", "When is my seat confirmed?", "How long is my seat held?", "Apply karne ke baad kya hoga?", "Seat kab confirm hogi?", "Seat kitni der hold hogi?", "When do I have to pay?"], true),
    qa("apply-expired", "apply", "Seat hold ended", "/apply",
      "If your seat hold has ended you can still pay from your payment page. Your seat is confirmed if one is available.",
      ["My seat expired", "I missed the payment deadline", "Payment ka time nikal gaya", "Can I still pay after the hold ended?"]),
    qa("apply-status", "support", "Checking an application", "/apply",
      `The chatbot cannot see applications or payments. Open the payment page link you were sent, or email ${email} with your reference. Never post your reference link, student ID or payment screenshot in chat.`,
      ["What is the status of my application?", "Is my payment confirmed?", "Check my application", "I have not received a reply", "Meri application ka kya hua?", "Meri payment confirm hui?", "Where is my confirmation?", "I paid but got no answer"]),
    qa("apply-lost-link", "support", "Lost payment or welcome link", "/apply",
      `Applying again with the same email or WhatsApp number can bring back an unfinished application's payment page. For a lost welcome link, email ${email} with your reference. Keep these links private.`,
      ["I lost my payment link", "I can't find my welcome page", "Link nahi mil raha", "Link gum ho gaya", "Resend my link", "Zoom link kahan hai?"]),
    qa("apply-duplicate", "apply", "Applying twice", "/apply",
      "One application per program for the same email or WhatsApp number. Applying again takes you back to your open application, or tells you that you have already applied.",
      ["Can I apply twice?", "It says I've already applied", "Do baar apply ho gaya", "Can I apply for two programs?", "Already applied ka message aa raha hai"]),
    qa("apply-waitlist", "apply", "Waitlist", "/courses",
      "Courses without a start date use a waitlist: join on the course page and the team contacts you when dates are set. If an enrolment program is full you are also placed on a waitlist. Please do not pay while on a waitlist. A waitlist place does not guarantee a seat.",
      ["What is the waitlist?", "How do I join the waitlist?", "I'm on the waitlist, what now?", "Waitlist kya hai?", "Should I pay while on the waitlist?", "Program full hai to?"]),
    qa("apply-response-time", "support", "Reply times", "/apply",
      "Course applications and waitlist forms and team training requests: within one business day. Payment proof: verified within 12 hours. Scholarship requests: reviewed within 48 hours.",
      ["How long until you reply?", "When will you contact me?", "Kitni der mein jawab aayega?", "Payment verify hone mein kitna time lagta hai?", "How long does approval take?"]),
    qa("apply-change", "support", "Changing or cancelling an application", "/apply",
      `Email ${email} with your reference to correct your details, change program or cancel.`,
      ["I want to change my course", "How do I update my details?", "I entered the wrong email", "Application cancel karni hai", "Email ghalat likh di", "Can I transfer my seat to a friend?"]),
    qa("apply-rejected", "support", "Application not confirmed", "/apply",
      `The message you received gives the reason. If you think it is a mistake, reply to it or email ${email} with your reference.`,
      ["Why was my application rejected?", "My payment was rejected", "Application reject kyun hui?", "You asked me for more information", "Info needed ka message aaya hai"]),
    qa("apply-form-error", "support", "Form problems", "/apply",
      `Check the highlighted fields and your connection. If it says too many attempts, wait a while. If the page is old, refresh it. Still stuck: email ${email}.`,
      ["The form is not working", "I can't submit the application", "Too many attempts error", "Form submit nahi ho raha", "Website error de rahi hai"]),

    // ── Students and scholarship ───────────────────────────────────────────
    qa("students-proof", "apply", "Student proof for the students program", "/apply?program=students",
      `A university email ending in ${settings.studentEmailSuffixes.join(" or ")} needs no student ID. With any other email, upload your student ID: JPG, PNG or PDF, up to 5 MB. Only admissions staff can see it.`,
      ["Do I need a student ID?", "I don't have a university email", "Student card zaroori hai?", "Gmail se apply kar sakta hun?", "How do I prove I'm a student?", "Student ID ka format kya hai?"], true),
    qa("students-university", "apply", "Which universities are accepted", "/apply?program=students",
      "The form suggests universities, but you can type any university.",
      ["My university is not in the list", "Which universities are accepted?", "Meri university list mein nahi hai", "Can school or college students apply?"]),
    qa("scholarship", "scholarship", "Scholarship", "/apply?program=students",
      "The AI & Tech Foundations for Students application has a scholarship request for applicants in Pakistan who are orphans and cannot afford the fee. Tick the option in the form and give a reference for verification (a university office, orphanage or NGO, with a phone number or email). Requests are private, seen only by admissions staff, and reviewed within 48 hours. No payment is needed to request it. No other scholarship is published.",
      ["Do you offer scholarships?", "Is there financial aid?", "I can't afford the fee", "Scholarship for orphans", "Scholarship hai?", "Main yateem hun, fee maaf ho sakti hai?", "Fees afford nahi kar sakta", "اسکالرشپ ہے؟"]),

    // ── Payment ────────────────────────────────────────────────────────────
    qa("payment-methods", "payment", "Payment methods", "/apply",
      `${pricingDetails.paymentMethods.join("; ")}. The currency depends on the country you choose: PKR in Pakistan, SAR in Saudi Arabia where a SAR price exists, otherwise USD. Card payments are processed by Stripe.`,
      ["How can I pay?", "What payment methods do you accept?", "Can I pay with JazzCash?", "Can I pay by Easypaisa?", "Do you accept credit cards?", "Is PayPal accepted?", "Payment kaise karun?", "Fees kaise jama karun?", "ادائیگی کیسے کریں؟"]),
    qa("payment-pakistan", "payment", "Paying from Pakistan", "/apply",
      "Choose bank transfer, JazzCash or Easypaisa in the form. After you apply, your payment page shows the account. Pay the exact amount, use your reference as the payment reference, and upload the screenshot on that page. It is verified within 12 hours.",
      ["How do I pay from Pakistan?", "What is the bank account number?", "JazzCash number kya hai?", "Easypaisa account dein", "Account number bhejein", "Bank transfer ka tareeqa", "IBAN kya hai?"]),
    qa("payment-international", "payment", "Paying from outside Pakistan", "/apply",
      "Applicants outside Pakistan pay by debit or credit card through Stripe after applying. Confirmation is usually automatic and can take a minute; refresh your payment page.",
      ["How do I pay from Saudi Arabia?", "How do I pay from the USA or UAE?", "Card payment kaise hogi?", "Is card payment secure?", "International students kaise pay karein?", "My card was declined", "Bahar mulk se payment kaise karein?"]),
    qa("payment-screenshot", "payment", "Uploading the payment screenshot", "/apply",
      "Upload on your own payment page: JPG, PNG, HEIC or PDF, 8 MB each or smaller. Make sure the amount, transaction ID, date and receiver are readable. Do not send it in this chat.",
      ["How do I upload my payment screenshot?", "Where do I send the receipt?", "Screenshot upload nahi ho raha", "What file types can I upload?", "Receipt kahan bhejun?", "Payment proof kaise dun?"]),
    qa("payment-safety", "payment", "Paying safely", "/apply",
      `Only pay to an account shown on your payment page or sent by IMTA AI Institute. The chatbot never gives account numbers or asks for card details, PINs or one-time codes. If something looks wrong, email ${email} first.`,
      ["Someone asked me to pay to another account", "Is this account really yours?", "How do I avoid payment scams?", "Kisi ne alag number par paise mange", "Is it safe to pay?", "Can I give you my card number?"]),
    qa("payment-wrong-amount", "payment", "Wrong amount or payment problem", "/apply",
      `Do not pay again. Upload the proof you have on your payment page, or email ${email} with your reference. A person checks every screenshot payment.`,
      ["I sent the wrong amount", "I paid twice", "Ghalat amount bhej di", "Do baar payment ho gayi", "I paid to the wrong account", "Charged but not confirmed"]),
    qa("payment-ai-check", "privacy", "How payment screenshots are checked", "/privacy",
      "Only the payment screenshot is sent to an AI provider (OpenAI) to read it, without your application details. A person makes the decision. Student IDs are never sent to AI.",
      ["Who sees my payment screenshot?", "Does AI check my payment?", "Is my student ID shared with AI?", "Meri payment kaun check karta hai?"]),

    // ── Confirmed students ─────────────────────────────────────────────────
    qa("welcome-page", "support", "Welcome page and class links", "/apply",
      "Once your seat is confirmed you get a private welcome page: Zoom link, what to do before the first class, schedule, and a button to add all sessions to your calendar. Links can change, so use that page. Times are shown in Pakistan time. Keep the link private.",
      ["How do I join my class?", "Where is the Zoom link?", "How do I add classes to my calendar?", "Class kaise join karun?", "Class ka link kab milega?", "Where is my schedule?"]),

    // ── Teams ──────────────────────────────────────────────────────────────
    qa("teams-overview", "teams", "AI for Business training", "/for-teams",
      `${forCompanies.description} ${forCompanies.offers.map((o) => `${o.title}: ${o.description}.`).join(" ")}`,
      ["Do you train companies?", "Corporate AI training", "Can you train my team?", "AI for Business kya hai?", "Company ke liye training hai?", "Do you offer workshops for leaders?", "On-site training?", "Meri team ko train kar sakte hain?"]),
    qa("teams-quote", "teams", "Team training quote", "/for-teams#inquiry",
      "Team training is quoted for your company; no fixed price is published. Fill in the form at /for-teams#inquiry: company name, work email, team size (1-10, 11-50, 51-200, 200+), online or on-site, country, timeline and optional notes. The team replies within one business day.",
      ["How much does corporate training cost?", "How do I request a quote?", "Team training form", "Quotation chahiye", "Corporate training ki fees?", "Is there a minimum team size?"]),
    qa("teams-custom", "teams", "Custom programs and building AI systems", "/for-teams",
      "Private programs are built around your company's tools, data policies and daily work, from one-day leadership workshops to multi-week team programs. With AI adoption support, IMTA trains your team and then builds the AI systems it needs.",
      ["Can you customize the training?", "Can you build AI systems for us?", "Do you build chatbots or automations for companies?", "Hamari company ke liye custom program?", "Can you build AI agents for my business?"]),
    qa("teams-vs-individual", "teams", "Individual course or team training", "/for-teams",
      "The courses in the catalog are for individuals. A manager learning alone can look at AI for Business Leaders (a 1-day workshop). To train several people at a company, use private AI for Business training.",
      ["What is the difference between AI for Business and AI for Business Leaders?", "Should my company take a course or team training?", "Manager ke liye kaun sa course?"]),

    // ── Explore ────────────────────────────────────────────────────────────
    qa("explore-page", "explore", "Explore AI page", "/explore",
      "Free, beginner-friendly examples of how students, job seekers and professionals use AI, an automation demo and a course finder. No sign-up needed. The examples are pre-written by the team, not live AI.",
      ["What is Explore AI?", "Can I try AI examples for free?", "Show me what AI can do", "AI ke examples dikhayein", "What can I do with AI?"]),
    qa("explore-finder", "explore", "Course finder", "/explore#course-finder",
      "Answer four questions (who you are, your goals, your AI experience, your area of interest) and get one to three suggested courses. No email or sign-up.",
      ["Help me choose a course", "Which course is right for me?", "I don't know which course to take", "Mere liye kaun sa course sahi hai?", "Kaun sa course karun?", "Recommend a course", "مجھے کون سا کورس کرنا چاہیے؟"]),
    qa("explore-responsible", "explore", "Using AI responsibly", "/explore",
      responsibleAi.principles.map((p) => `${p.title}: ${p.description}`).join(" "),
      ["How do I use AI responsibly?", "Is using AI cheating?", "Can AI be wrong?", "Is it safe to paste company data into ChatGPT?", "AI ka sahi istemal kaise karein?", "Kya AI use karna cheating hai?"]),

    // ── Privacy ────────────────────────────────────────────────────────────
    qa("privacy-data", "privacy", "What happens to your data", "/privacy",
      "Uploaded files are private, limited to our server and authorized IMTA staff. Personal information is not sold or used for advertising. No analytics, advertising or tracking cookies are used. Details: /privacy.",
      ["Is my data safe?", "What data do you collect?", "Do you sell my data?", "Do you use cookies?", "Mera data mehfooz hai?", "Privacy policy kya hai?"]),
    qa("privacy-chat", "privacy", "About this chat", "/privacy",
      `This is an AI assistant, not a person. Messages are sent to OpenAI to write the replies, and IMTA does not keep the conversation. It can be wrong, so check important details on the page or by email: ${email}. Do not share personal or payment details here.`,
      ["Are you a human or a bot?", "Is this chat saved?", "Who reads my messages here?", "Are you ChatGPT?", "Kya aap robot hain?", "Yeh chat kaun parhta hai?"]),
    qa("privacy-delete", "privacy", "See, correct or delete your data", "/privacy",
      `Email ${email} from the address you used to ask to see, correct or delete your information, or to stop being contacted.`,
      ["Delete my data", "How do I unsubscribe?", "Stop sending me messages", "Mera data delete karein", "Remove me from WhatsApp messages"]),
    qa("terms-materials", "privacy", "Recordings and materials rules", "/terms",
      "Recordings are for your own learning; do not share or redistribute them. You may use course materials for your own learning and work, but not resell or publish them as your own course.",
      ["Can I share the recordings?", "Can I share my account or class link?", "Can I resell the material?", "Recording dost ko de sakta hun?", "Terms and conditions"]),
  ];
}
