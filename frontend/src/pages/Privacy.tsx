import { Link } from 'react-router-dom'
import { LegalDoc, type LegalSection } from '../components/LegalDoc'
import { PrivacyHighlights } from '../components/PrivacyHighlights'

const SECTIONS: LegalSection[] = [
  {
    id: 'overview',
    title: 'Overview',
    body: (
      <>
        <p>
          EchoCare AI ("EchoCare", "we", "us") is a study companion that helps students understand lectures. It
          records and transcribes lectures, translates between languages, generates notes, summaries, flashcards and
          practice questions, and offers planning and wellbeing tools. This Privacy Policy explains what information we
          collect, how we use it, who can see it, and the choices you have.
        </p>
        <p>
          By creating an account or using EchoCare AI you agree to the practices described here. If you do not agree,
          please do not use the service.
        </p>
      </>
    ),
  },
  {
    id: 'information-you-give',
    title: 'Information you give us',
    body: (
      <>
        <ul>
          <li>
            <strong>Account details</strong> — your name, email address and password. Passwords are stored only as
            salted hashes; we never keep your plain password.
          </li>
          <li>
            <strong>Lecture content</strong> — audio you record or upload, uploaded slides and documents (PDF, PPTX,
            DOCX, TXT), generated transcripts, translations, notes, summaries, flashcards, quizzes and recordings you
            save to your Lecture Library.
          </li>
          <li>
            <strong>Study data</strong> — subjects, tasks, due dates, exam planner entries, study diary items, focus
            sessions, messages you send to the Echo AI Assistant, and questions you ask the Hey Echo voice assistant
            (voice assistant questions and answers are kept in page memory only and are not saved to your account).
          </li>
          <li>
            <strong>Wellbeing check-ins</strong> — moods, notes and private journal entries you choose to write in the
            Student Tracker.
          </li>
          <li>
            <strong>Contact messages</strong> — the name, email, category, subject and message you submit through our
            <Link to="/contact"> Contact form</Link>.
          </li>
          <li>
            <strong>Live Classroom participation</strong> — the display name shown to your teacher while you are in a
            live class session.
          </li>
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
          Live classes are hosted by a teacher through the separate <strong>Teacher Panel</strong>. When a teacher
          starts a class, the presentation they selected (PDF or PowerPoint) is uploaded to our server and shared with
          students who are signed in to the Live Classroom while the class is running. Every slide change the teacher
          makes is broadcast in real time so your screen follows the teacher's.
        </p>
        <ul>
          <li>The shared deck is visible only to signed-in students during an active class session.</li>
          <li>Starting a new class replaces the previous session and its uploaded file.</li>
          <li>We do not record live sessions or store a history of who viewed which slide.</li>
          <li>Your personal slide decks saved in your own browser library are not uploaded to the teacher.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'automatic-data',
    title: 'Information collected automatically',
    body: (
      <>
        <ul>
          <li>
            <strong>Technical data</strong> — IP address, browser type, device information and server log entries
            needed to operate, secure and troubleshoot the service.
          </li>
          <li>
            <strong>Local browser storage</strong> — your student, teacher or admin sign-in token, theme and language
            preferences, test draft answers, and slide decks you import into your browser's local slide library
            (stored in IndexedDB on your device).
          </li>
          <li>
            <strong>Microphone & speech</strong> — when you use Live Classroom captioning, audio is processed to
            produce captions and transcripts. Depending on your browser and settings, speech recognition may be
            performed by your browser provider. When you use the Hey Echo voice assistant, audio clips are sent to
            Google Gemini to recognise your command or question; we do not save those clips. We only store the text
            transcripts you keep.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'how-we-use',
    title: 'How we use your information',
    body: (
      <>
        <ul>
          <li>To provide and personalise the features you use — transcription, translation, notes, study tools, planning and trackers.</li>
          <li>To generate AI outputs (translations, explanations, summaries, flashcards and answers) from the content you submit.</li>
          <li>To run live classes and sync teacher presentations to students in real time.</li>
          <li>To respond to your contact messages and support requests.</li>
          <li>To keep the service secure, prevent abuse, and maintain rate limits and authentication.</li>
          <li>To understand aggregate usage so we can improve the product.</li>
        </ul>
        <p>
          We do <strong>not</strong> sell your personal information, and we do not use your private notes, journals or
          lecture recordings for advertising.
        </p>
      </>
    ),
  },
  {
    id: 'ai-and-third-parties',
    title: 'AI processing & third-party services',
    body: (
      <>
        <p>
          EchoCare AI relies on carefully chosen service providers to work:
        </p>
        <ul>
          <li>
            <strong>Google Gemini</strong> — content you send for AI processing (lecture text, transcripts, prompts,
            uploaded lecture audio, voice assistant and voice chat clips, voice assistant questions and the relevant
            visible page context, and text to translate or summarize) is sent to Google's Gemini API to generate the
            response or transcript. Do not submit sensitive personal information you do not want processed by an AI
            provider.
          </li>
          <li>
            <strong>Text-to-speech providers</strong> — Google Translate TTS, Microsoft Edge TTS and Gemini TTS receive
            text (not your microphone audio) to generate spoken replies.
          </li>
          <li>
            <strong>Hosting &amp; infrastructure</strong> — the web frontend runs on Vercel and the backend, SQLite
            database and uploaded files run on Railway in Amsterdam. Both platforms process request data and logs on
            our behalf.
          </li>
          <li>
            <strong>Browser speech services</strong> — live captions, teacher speech and dictation use your browser's
            built-in Web Speech API, which can involve your device manufacturer or browser provider (for example
            Google in Chrome or Microsoft in Edge).
          </li>
          <li>
            <strong>Gmail SMTP (optional)</strong> — if configured, sends teacher enrolment invitation emails. When it
            is not configured, EchoCare opens a prefilled Gmail compose window instead.
          </li>
        </ul>
        <p>These providers process data only to deliver the service and under their own security and privacy commitments.</p>
      </>
    ),
  },
  {
    id: 'admin-panel',
    title: 'Admin Panel, Teacher Panel & who can see your data',
    body: (
      <>
        <p>
          EchoCare AI has a password-protected <strong>Admin Panel</strong> for administrators and a separate{' '}
          <strong>Teacher Panel</strong> for teachers. They use separate credentials and sign-in tokens.
        </p>
        <p>There are two administrator roles:</p>
        <ul>
          <li>
            <strong>Administrators</strong> — staff who can manage student accounts (view, suspend or delete), review
            study content and chats for support and moderation, manage supported languages and translations, replace AI
            API keys, and manage the platform.
          </li>
          <li>
            <strong>Super administrators</strong> — can do everything an administrator can, and can additionally
            create, promote, demote and remove administrator accounts.
          </li>
        </ul>
        <p>Through the Admin Panel, administrators can access:</p>
        <ul>
          <li>your account profile (name, email, sign-up date) and account status — never your plain password;</li>
          <li>your AI chats and messages, moods, journals, diary entries and reminders;</li>
          <li>your lecture list and metadata, with the ability to delete lectures where necessary;</li>
          <li>contact messages submitted through the Contact form, so they can reply and resolve them;</li>
          <li>supported languages and administrator accounts.</li>
        </ul>
        <p>Through the Teacher Panel, teachers can access only:</p>
        <ul>
          <li>their own profile, subjects and classes;</li>
          <li>students enrolled in their classes — name, email, roll number, class, enrolment status and invite link;</li>
          <li>their own tests, questions, attempts and scores;</li>
          <li>the live class audience for their enrolled students.</li>
        </ul>
        <p>
          Teacher endpoints do not expose student journals, moods, chat history or lecture transcripts. Teacher login
          events (email, teacher ID, IP address, browser/user-agent, time and result) are stored for security, and the
          Teacher Panel shows the most recent events.
        </p>
        <p>
          If you believe an administrator or teacher has accessed your data improperly, please report it through the{' '}
          <Link to="/contact">Contact form</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'storage-security',
    title: 'Data storage & security',
    body: (
      <>
        <p>
          The website is hosted on Vercel. The backend API, database and uploaded files are hosted on Railway in
          Amsterdam. Student data is stored in a <strong>SQLite database file</strong> at{' '}
          <code>/app/data/echocare.db</code> and uploaded files are stored at <code>/app/data/uploads</code>, both on
          Railway's persistent disk volume mounted at <code>/app/data</code>. EchoCare does not use a managed cloud
          database service such as PostgreSQL, Firebase, Supabase, MongoDB or AWS S3. When EchoCare is self-hosted, the
          same SQLite file and uploads folder are kept on that machine's disk.
        </p>
        <p>
          Passwords are hashed with PBKDF2-HMAC-SHA256 using a random salt and 120,000 iterations. Sign-in sessions use
          signed tokens, with separate student, teacher and admin sessions; student sessions last 30 days and teacher
          and admin sessions last 12 hours. Uploads have random filenames and a 20 MB audio limit, API keys stay
          server-side, and production traffic uses HTTPS.
        </p>
        <p>
          <strong>Important limits:</strong> EchoCare does not provide end-to-end or zero-knowledge encryption.
          Administrators have privileged access as described above, sign-in tokens are kept in browser localStorage, AI
          content is processed by Google Gemini, and disk or backup security at rest depends on Railway. No method of
          transmission or storage is completely secure, so we cannot guarantee absolute security.
        </p>
        <p>
          You are responsible for keeping your sign-in credentials confidential and for signing out on shared devices.
        </p>
      </>
    ),
  },
  {
    id: 'retention',
    title: 'Data retention & deletion',
    body: (
      <>
        <ul>
          <li>Your account and study data are kept while your account is active. There is no fixed automatic deletion schedule for all account data.</li>
          <li>You can delete individual items (lectures, notes, tasks, diary entries, chats, decks) at any time from within the app.</li>
          <li>Deleting a lecture also removes its stored audio file from disk.</li>
          <li>You may request deletion of your account and associated data by contacting us; an administrator can remove the account from the Admin Panel.</li>
          <li>Live Classroom presentation files are replaced when a new class starts and are not kept indefinitely.</li>
          <li>Contact messages remain in the Admin Panel inbox until they are deleted by an administrator.</li>
          <li>We may retain limited technical logs and teacher login security events (IP address, browser/user-agent and time) as required for security, troubleshooting and legal compliance.</li>
          <li>We do not sell your personal information or use your notes, journals or recordings for advertising.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'your-rights',
    title: 'Your rights & choices',
    body: (
      <>
        <p>Depending on where you live, you may have the right to:</p>
        <ul>
          <li>access the personal information we hold about you;</li>
          <li>correct inaccurate information;</li>
          <li>delete your data or account;</li>
          <li>object to or restrict certain processing;</li>
          <li>ask a question or raise a complaint about how your data is handled.</li>
        </ul>
        <p>
          You can exercise these rights through the <Link to="/contact">Contact form</Link>, and an administrator will
          review and respond. You can also clear locally stored data (theme, language preferences, sign-in token and
          local slide library) at any time through your browser settings.
        </p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies & browser storage',
    body: (
      <>
        <p>
          EchoCare AI does not use advertising cookies. We use browser storage (localStorage and IndexedDB) to keep you
          signed in, remember your theme and language preferences, and store slide decks you import into your personal
          library. Session tokens are required for the app and Admin Panel to function.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: "Children's privacy",
    body: (
      <>
        <p>
          EchoCare AI is intended for students and learners. If you are below the age of majority in your country, you
          should use the service with the consent and supervision of a parent, guardian or your educational institution.
          If you believe a child has provided personal information without appropriate consent, please contact us so we
          can remove it.
        </p>
      </>
    ),
  },
  {
    id: 'international',
    title: 'International data transfers',
    body: (
      <>
        <p>
          Our service providers (including hosting and AI providers) may process and store data in countries other than
          your own. Wherever your data is processed, we require providers to protect it consistent with this policy.
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: (
      <>
        <p>
          We may update this Privacy Policy from time to time. When we make significant changes we will update the
          "Last updated" date at the top of this page. Continuing to use EchoCare AI after an update means you accept
          the revised policy.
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
          Questions, requests or concerns about privacy? Send us a message through the{' '}
          <Link to="/contact">Contact form</Link>. Your message is delivered to the EchoCare AI admin team and reviewed
          in the <strong>Admin Panel</strong> (Messages inbox). You can also read our{' '}
          <Link to="/terms">Terms &amp; Conditions</Link>.
        </p>
      </>
    ),
  },
]

export function Privacy() {
  return (
    <LegalDoc
      eyebrow="Legal"
      title="Privacy Policy"
      updated="December 24, 2026"
      intro="Your lectures, slides, notes and journals are personal. This policy explains what EchoCare AI collects, how AI and live classroom features handle your content, and how the Admin Panel and Teacher Panel manage and protect accounts."
      notice={<PrivacyHighlights />}
      sections={SECTIONS}
    />
  )
}
