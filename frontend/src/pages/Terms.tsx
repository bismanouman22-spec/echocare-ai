import { Link } from 'react-router-dom'
import { LegalDoc, type LegalSection } from '../components/LegalDoc'

const SECTIONS: LegalSection[] = [
  {
    id: 'acceptance',
    title: 'Acceptance of these Terms',
    body: (
      <>
        <p>
          These Terms &amp; Conditions ("Terms") govern your use of EchoCare AI (the "Service"), a study companion that
          helps students understand lectures through transcription, translation, AI notes, study tools, planning,
          wellbeing check-ins and live classroom sessions. By creating an account or using the Service you agree to
          these Terms and to our <Link to="/privacy">Privacy Policy</Link>.
        </p>
        <p>If you do not agree with these Terms, you must not use the Service.</p>
      </>
    ),
  },
  {
    id: 'eligibility',
    title: 'Who can use EchoCare AI',
    body: (
      <>
        <p>
          You may use EchoCare AI if you can form a binding contract in your jurisdiction and are of the age of majority
          where you live. Students under that age should use the Service only with the consent and supervision of a
          parent, guardian or educational institution. By using the Service you confirm the information you provide is
          accurate and complete.
        </p>
      </>
    ),
  },
  {
    id: 'accounts',
    title: 'Your account',
    body: (
      <>
        <ul>
          <li>You must provide a valid email address and choose a secure password.</li>
          <li>You are responsible for all activity that happens under your account and for keeping your password confidential.</li>
          <li>Do not share your account or create accounts for others without permission.</li>
          <li>Notify us immediately via the <Link to="/contact">Contact form</Link> if you suspect unauthorised access.</li>
          <li>Administrators may suspend or terminate accounts that violate these Terms or put the Service or other users at risk.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'acceptable-use',
    title: 'Acceptable use',
    body: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>use the Service for any unlawful, harmful, harassing or fraudulent purpose;</li>
          <li>upload or share content that infringes someone else's copyright, privacy or other rights;</li>
          <li>record or upload lectures without permission where consent is required by your institution or law;</li>
          <li>attempt to reverse engineer, probe, overload, scrape or disrupt the Service or its servers;</li>
          <li>attempt to bypass authentication, access another user's account or data, or gain unauthorised access to the Admin Panel;</li>
          <li>use the Service to distribute malware, spam or abusive content;</li>
          <li>misuse AI features to generate harmful or deceptive material.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'live-classroom',
    title: 'Live Classroom & teacher presentations',
    body: (
      <>
        <p>
          Live Classroom sessions are hosted by a teacher or administrator through the password-protected{' '}
          <strong>Admin Panel</strong>. When a teacher starts a class:
        </p>
        <ul>
          <li>the presentation they open from their computer (PDF or PowerPoint) is uploaded and shown to students signed in to the Live Classroom;</li>
          <li>slide changes made by the teacher appear automatically on students' screens in real time;</li>
          <li>the class remains active until the teacher ends it, after which students return to their own workspace.</li>
        </ul>
        <p>
          Access to a live class requires a signed-in EchoCare AI student account. Live classes may be recorded in
          transcripts by individual students using their own captioning tools, but you may not sell, publish or
          redistribute the teacher's presentation slides or class materials without the teacher's permission. Teachers
          and administrators may end or restart a class at any time, and content is shared for educational purposes
          only.
        </p>
      </>
    ),
  },
  {
    id: 'your-content',
    title: 'Your content & licence',
    body: (
      <>
        <p>
          You keep ownership of the lectures, slides, notes, journals and other content you create or upload ("Your
          Content"). To operate the Service you grant EchoCare AI a limited licence to store, process, transmit and
          display Your Content — including sending relevant text to AI providers to produce transcriptions, translations,
          summaries and study materials — solely for the purpose of providing the Service to you.
        </p>
        <p>
          You are responsible for ensuring you have the right to upload or record Your Content. You should not upload
          content you do not have permission to use.
        </p>
      </>
    ),
  },
  {
    id: 'ai-disclaimer',
    title: 'AI-generated content & disclaimers',
    body: (
      <>
        <p>
          EchoCare AI uses artificial intelligence to transcribe audio, translate text, generate notes, summaries,
          flashcards, multiple-choice questions and chat responses. AI output can be incomplete, inaccurate or outdated.
          Always review and verify AI-generated content against your official course materials and instructors before
          relying on it for exams, assignments or decisions.
        </p>
        <p>
          The Service is provided for educational support only and is not a substitute for professional teaching,
          academic advice, or legal, financial or medical advice.
        </p>
      </>
    ),
  },
  {
    id: 'wellbeing',
    title: 'Wellbeing features',
    body: (
      <>
        <p>
          Mood check-ins, journals and diary tools are self-reflection aids and are not a medical or mental-health
          service, diagnosis or treatment. If you are experiencing a crisis or distress, please contact a qualified
          professional or local emergency service immediately. Your journal entries stay tied to your account, though
          administrators may access study data for support and moderation as described in our{' '}
          <Link to="/privacy">Privacy Policy</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'admin-panel',
    title: 'Admin Panel & moderation',
    body: (
      <>
        <p>
          The Admin Panel is the teacher and administrator console for EchoCare AI. Administrators can manage student
          accounts (view, suspend, delete), manage study content and chats, manage languages, replace AI keys and host
          Live Classroom sessions; super administrators can also manage other administrator accounts. We may use these
          tools to enforce these Terms, respond to reports, protect users and maintain the Service. Administrators must
          use their access only for legitimate operational and support purposes.
        </p>
        <p>
          If you believe your account or content was moderated in error, you may appeal through the{' '}
          <Link to="/contact">Contact form</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'ip',
    title: 'Intellectual property',
    body: (
      <>
        <p>
          The EchoCare AI name, logo, design, software and features are owned by EchoCare AI and protected by applicable
          intellectual property laws. These Terms do not grant you any right to use our branding or software except as
          needed to use the Service. Your Content remains yours as described above.
        </p>
      </>
    ),
  },
  {
    id: 'availability',
    title: 'Availability, changes & third-party services',
    body: (
      <>
        <p>
          We work to keep EchoCare AI available but we do not guarantee uninterrupted or error-free access. The Service
          relies on third-party providers (hosting and AI services) and may be affected by maintenance, network issues
          or outages outside our control. We may add, change or remove features at any time, and may update these Terms
          by revising the "Last updated" date on this page.
        </p>
      </>
    ),
  },
  {
    id: 'warranties',
    title: 'Disclaimer of warranties',
    body: (
      <>
        <p>
          To the maximum extent permitted by law, the Service is provided "as is" and "as available" without warranties
          of any kind, whether express or implied, including merchantability, fitness for a particular purpose and
          non-infringement. We do not warrant that transcripts, translations, AI responses or shared slides will be
          accurate, complete or uninterrupted.
        </p>
      </>
    ),
  },
  {
    id: 'liability',
    title: 'Limitation of liability',
    body: (
      <>
        <p>
          To the maximum extent permitted by law, EchoCare AI and its team will not be liable for any indirect,
          incidental, special, consequential or punitive damages, or for any loss of data, profits, grades, opportunity
          or goodwill arising from your use of the Service. Our total liability for any claim will not exceed the amount
          you paid us (if any) in the twelve months before the claim arose.
        </p>
      </>
    ),
  },
  {
    id: 'indemnity',
    title: 'Indemnification',
    body: (
      <>
        <p>
          You agree to indemnify and hold harmless EchoCare AI and its team from claims, damages and expenses (including
          reasonable legal fees) arising from your misuse of the Service, your Content, or your violation of these Terms
          or the rights of others.
        </p>
      </>
    ),
  },
  {
    id: 'termination',
    title: 'Termination',
    body: (
      <>
        <p>
          You may stop using the Service at any time and request account deletion. We may suspend or terminate your
          access if you breach these Terms, if required by law, or if continuing the account would harm the Service or
          other users. Sections that by their nature should survive termination — including intellectual property,
          disclaimers and limitation of liability — will continue to apply.
        </p>
      </>
    ),
  },
  {
    id: 'governing-law',
    title: 'Governing law & disputes',
    body: (
      <>
        <p>
          These Terms are governed by the laws of the Islamic Republic of Pakistan, without regard to conflict-of-law
          rules. Before starting any formal proceeding, please contact us through the <Link to="/contact">Contact form</Link>{' '}
          so we can try to resolve the issue informally. If a dispute cannot be resolved informally, it will be handled
          by the competent courts of Pakistan.
        </p>
      </>
    ),
  },
  {
    id: 'contact',
    title: 'Contact us',
    body: (
      <>
        <p>
          Questions about these Terms? Send us a message through the <Link to="/contact">Contact form</Link>; it goes
          straight to the EchoCare AI admin team's inbox in the Admin Panel. You can also review our{' '}
          <Link to="/privacy">Privacy Policy</Link> to understand how your data is handled.
        </p>
      </>
    ),
  },
]

export function Terms() {
  return (
    <LegalDoc
      eyebrow="Legal"
      title="Terms & Conditions"
      updated="December 22, 2026"
      intro="The rules for using EchoCare AI — your account, lecture content, AI-generated study materials, teacher-hosted Live Classroom sessions and the Admin Panel."
      sections={SECTIONS}
    />
  )
}
