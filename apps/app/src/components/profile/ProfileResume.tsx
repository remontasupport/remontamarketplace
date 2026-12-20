import { forwardRef, type ReactNode } from "react";
import type { ResumeContent } from "@/features/worker/resume";
import "@/app/styles/profile-resume.css";

/**
 * The worker's profile as a one-page resume (features/worker/resume.ts): the dashboard Apply's
 * image and the shared profile link, where a .resume-screen around it lets it follow the window. A sidebar (photo,
 * name, details, short lists) and a main column (About Me, then the sections, labelled on the left). Presentational:
 * content in, nothing out. A section with nothing in it is left out.
 */
const ProfileResume = forwardRef<HTMLDivElement, { content: ResumeContent }>(function ProfileResume({ content: c }, ref) {
  return (
    <div ref={ref} className="resume-page">
      <aside className="resume-side">
        {c.photo ? <img className="resume-photo" src={c.photo} alt="" /> : <div className="resume-photo resume-initials">{c.initials}</div>}
        <h1 className="resume-name">{c.name}</h1>
        <p className="resume-roles">{c.roles}</p>

        {c.details.length > 0 && (
          <SideSection title="Details">
            {c.details.map((d) => (
              <div key={d.label} className="resume-detail">
                <p className="resume-detail-label">{d.label}</p>
                <p className="resume-detail-value">{d.value}</p>
              </div>
            ))}
          </SideSection>
        )}
        <Chips title="Languages" items={c.languages} />
        <Chips title="Interests" items={c.interests} />
        <Chips title="Good to know" items={c.goodToKnow} />
        {c.hours.length > 0 && (
          <SideSection title="Working hours">
            {c.hours.map((h) => (
              <div key={h.day} className="resume-detail">
                <p className="resume-detail-label">{h.day}</p>
                <p className="resume-detail-value">{h.times}</p>
              </div>
            ))}
          </SideSection>
        )}
      </aside>

      <main className="resume-main">
        {c.about && <p className="resume-about">{c.about}</p>}

        {c.experience.length > 0 && (
          <Section title="Experience">
            {c.experience.map((e) => (
              <Row key={e.area} label={e.area}>
                <p className="resume-text">{e.description}</p>
                {e.knowsAbout.length > 0 && <p className="resume-text resume-knows"><strong>Knows about:</strong> {e.knowsAbout.join(", ")}</p>}
              </Row>
            ))}
          </Section>
        )}
        {c.jobs.length > 0 && (
          <Section title="Work history">
            {c.jobs.map((j, i) => (
              <Row key={i} label={j.years}>
                <p className="resume-row-title">{j.title}</p>
                {j.company && <p className="resume-row-sub">{j.company}</p>}
              </Row>
            ))}
          </Section>
        )}
        {c.services.length > 0 && (
          <Section title="Services">
            {c.services.map((s) => (
              <Row key={s.category} label={s.category}>
                <List items={s.items} />
              </Row>
            ))}
          </Section>
        )}
        {c.uniqueServices.length > 0 && (
          <Section title="Unique services">
            <List items={c.uniqueServices} twoColumns />
          </Section>
        )}
        {c.education.length > 0 && (
          <Section title="Education">
            {c.education.map((e, i) => (
              <Row key={i} label={e.dates}>
                {e.title && <p className="resume-row-title">{e.title}</p>}
                {e.institution && <p className="resume-row-sub">{e.institution}</p>}
              </Row>
            ))}
          </Section>
        )}
        {c.funFact && (
          <Section title="Fun fact">
            <p className="resume-text">{c.funFact}</p>
          </Section>
        )}
      </main>
    </div>
  );
});

export default ProfileResume;

function SideSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="resume-side-title">{title}</h2>
      {children}
    </section>
  );
}

function Chips({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <SideSection title={title}>
      <div className="resume-chips">
        {items.map((item) => <span key={item} className="resume-chip">{item}</span>)}
      </div>
    </SideSection>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="resume-section">
      <h2 className="resume-section-title">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="resume-row">
      <p className="resume-row-label">{label}</p>
      <div>{children}</div>
    </div>
  );
}

function List({ items, twoColumns = false }: { items: string[]; twoColumns?: boolean }) {
  return (
    <ul className={twoColumns ? "resume-list resume-list-two" : "resume-list"}>
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );
}
