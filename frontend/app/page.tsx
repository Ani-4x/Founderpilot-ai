import Link from "next/link";
import { Fragment } from "react";
import { ArrowDownRight, ArrowRight, ExternalLink, FileCheck2, Mail, ScanSearch, Waypoints } from "lucide-react";
import SystemCheck from "@/components/SystemCheck";
import WorkflowDemo from "@/components/WorkflowDemo";
import Reveal from "@/components/Reveal";
import Mascot from "@/components/Mascot";
import ScrollFlight from "@/components/ScrollFlight";
import { CONTACT } from "@/lib/contact";

const journey = ["Define the problem", "Explore solutions", "Research competitors", "Validate & decide", "Build your blueprint"];

export default function Home() {
  return <div className="marketing">
    <section className="launch-hero landing-wrap">
      <div className="launch-copy">
        <p className="launch-kicker"><span /> Startup validation workspace</p>
        <h1>Your startup idea deserves <em><span className="hl">more than a guess.</span></em></h1>
        <p>Explore opportunities, research competitors, validate assumptions, and turn your next big idea into an evidence-backed MVP.</p>
        <div className="launch-actions"><Link className="cta" href="/new">Validate Your Idea <ArrowRight size={17} /></Link><a className="quiet-link" href="#workflow">Explore the workflow <ArrowDownRight size={16} /></a></div>
      </div>
      <div className="hero-stage"><Mascot pose="wave" size={96} /><WorkflowDemo /></div>
    </section>
    <section className="journey-band" aria-label="Startup validation journey">
      <ol className="landing-wrap">{journey.map(title => <li key={title}><span>{title}</span><ArrowRight className="journey-arrow" size={14} /></li>)}</ol>
    </section>
    <div className="landing-wrap showcases" id="capabilities">
      <Reveal className="showcase" flight>
        <div className="showcase-visual evidence-visual"><Mascot pose="search" size={78} /><div className="sample-document"><ScanSearch size={23} /><span>Source record</span><i /><i /><i /></div>
          <div className="sample-annotation"><FileCheck2 size={17} /> Source-supported</div><span className="visual-caption">Evidence review · interface illustration</span></div>
        <div className="showcase-copy"><p className="launch-kicker">Market research</p><h2>Follow the <span className="accent-word">evidence.</span></h2><p>Open the sources behind competitor findings, see which claims are supported, and identify the gaps you still need to investigate.</p><Link href="/projects" className="quiet-link">Open your workspace <ArrowRight size={16} /></Link></div>
      </Reveal>
      <Reveal className="showcase showcase-reverse" flight>
        <div className="showcase-visual plan-visual"><Mascot pose="plan" size={78} /><span className="visual-caption">Blueprint · interface illustration</span>
          {["Define scope", "Build the prototype", "Test with customers"].map((stage,i) => <div className="sample-milestone" key={stage} style={{ marginInlineStart: `${i * 10}%` }}><Waypoints size={17} /><span>{stage}</span></div>)}</div>
        <div className="showcase-copy"><p className="launch-kicker">MVP blueprint</p><h2>Turn a decision into a <span className="accent-word">plan.</span></h2><p>Choose the direction yourself, then scope the features, estimate the budget, and plan the customer experiments that will guide your first release.</p><Link href="/new" className="quiet-link">Start with a project brief <ArrowRight size={16} /></Link></div>
      </Reveal>
      <section id="system" data-flight><SystemCheck /></section>
      <section className="launch-footer" data-flight><div><h2>What are you thinking of building?</h2><p>Start with the problem you want to solve.</p></div><Link className="cta" href="/new">Validate Your Idea <ArrowRight size={17} /></Link></section>
    </div>
    <section className="landing-runway landing-wrap" data-flight-land aria-label="Contact the developers">
      <div className="runway-strip" aria-hidden="true"><i /><span className="runway-lights" /></div>
      <div className="contact-card">
        <p className="launch-kicker">Touchdown</p>
        <h2>Built by {CONTACT.people.map((p, i) => <Fragment key={p.name}>{i > 0 && " & "}<span className="hl">{p.name}</span></Fragment>)}</h2>
        <p>{CONTACT.role}. Questions, feedback or an idea to talk through? Get in touch.</p>
        <div className="contact-links">
          {CONTACT.people.flatMap(p => [
            p.email && <a key={`${p.name}-mail`} className="contact-link" href={`mailto:${p.email}`}><Mail size={15} />{p.name}</a>,
            p.github && <a key={`${p.name}-gh`} className="contact-link" href={p.github} target="_blank" rel="noreferrer">{p.name} on GitHub <ExternalLink size={15} /></a>,
            p.linkedin && <a key={`${p.name}-in`} className="contact-link" href={p.linkedin} target="_blank" rel="noreferrer">{p.name} on LinkedIn <ExternalLink size={15} /></a>,
          ])}
        </div>
      </div>
    </section>
    <ScrollFlight />
  </div>;
}
