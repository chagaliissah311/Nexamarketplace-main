"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Check, MapPin, ShieldCheck, Ticket } from "lucide-react";
import { ticketAvailability } from "@/lib/ticketAvailability";
import styles from "./EventTicketSelector.module.css";

const money = (value) => Number(value || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 });

export default function EventTicketSelector({ event, selectedId, onSelect, onContinue }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const tiers = event.ticketTiers || [];
  const selected = tiers.find((tier) => tier.id === selectedId);
  const selectedState = selected ? ticketAvailability(selected, now) : null;
  const picture = event.heroImage || event.product?.images?.[0];

  return <section className={styles.market} aria-label="Choose your ticket">
    <div className={styles.heading}><div><p className={styles.eyebrow}>YOUR EXPERIENCE STARTS HERE</p><h2>Find your kind of ticket.</h2></div><span className={styles.secure}><ShieldCheck size={15} /> Secure booking</span></div>
    <div className={styles.layout}>
      <div className={styles.preview}>
        {picture && <div className={styles.photo} style={{ backgroundImage: `url(${JSON.stringify(picture)})` }} />}
        <div className={styles.previewTop}><span><MapPin size={14} /> {event.venue || "Venue to be announced"}</span><Ticket size={22} /></div>
        <div className={styles.previewTitle}><p>BE THERE. BE PART OF IT.</p><h3>{event.title}</h3></div>
        <div className={styles.detail} aria-live="polite">
          <p className={styles.eyebrow}>TICKET DETAILS</p>
          <h3>{selected?.name || "Your experience, your choice"}</h3>
          <p>{selected?.description || "Select a ticket to explore what’s included."}</p>
          {selected && <><ul>{(Array.isArray(selected.benefits) ? selected.benefits.filter((value) => typeof value === "string" && value.trim()) : []).map((benefit, index) => <li key={index}><Check size={15} />{benefit}</li>)}</ul><div className={styles.detailFooter}><strong>KES {money(selected.price)}</strong><span>{selectedState.label}</span></div></>}
        </div>
      </div>
      <div className={styles.tiers}>
        {tiers.map((tier, index) => {
          const state = ticketAvailability(tier, now);
          const chosen = tier.id === selectedId;
          const benefits = Array.isArray(tier.benefits) ? tier.benefits.filter((value) => typeof value === "string" && value.trim()) : [];
          return <button type="button" key={tier.id} disabled={!state.available} aria-pressed={chosen} aria-label={`${tier.name}, KES ${money(tier.price)}, ${state.label}`} onClick={() => onSelect(tier.id)} className={`${styles.ticket} ${styles[`tone${index % 3}`]} ${chosen ? styles.selected : ""}`}>
            <span className={styles.iconRail}><Ticket size={21} /><span>{String(index + 1).padStart(2, "0")}</span></span>
            <span className={styles.ticketBody}><span className={styles.category}>{tier.description || "Event admission"}</span><strong className={styles.tierName}>{tier.name}</strong><span className={styles.availability}>{state.label}</span>
              {benefits.slice(0, 2).map((benefit, i) => <span key={i} className={styles.benefit}><Check size={13} />{benefit}</span>)}
              {state.filled != null && <span className={styles.capacity}><span>{state.filled}% filled</span><span className={styles.track}><span style={{ width: `${state.filled}%` }} /></span></span>}
            </span>
            <span className={styles.stub}><span className={styles.currency}>KES</span><strong>{money(tier.price)}</strong><span className={styles.selectLabel}>{chosen ? <><Check size={13} /> Selected</> : state.available ? <>Select <ArrowUpRight size={13} /></> : state.label}</span></span>
          </button>;
        })}
        {!tiers.length && <p className={styles.empty}>Tickets have not been released yet. Check back soon.</p>}
        <div className={styles.bottom}><ShieldCheck size={20} /><div><strong>A place for every kind of fan.</strong><p>Choose your ticket. Bring your people. Make a memory.</p></div></div>
        {onContinue && <button type="button" className={styles.continue} disabled={!selectedState?.available} onClick={() => onContinue(selectedId)}>Continue with {selected?.name || "a ticket"}<ArrowUpRight size={18} /></button>}
      </div>
    </div>
  </section>;
}
