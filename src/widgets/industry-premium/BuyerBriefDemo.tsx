"use client";

import { useRef, useState } from "react";
import {
  ArrowRight, ArrowUpRight, Boxes, Building2, ClipboardCheck, Cpu, Factory, FileText, Forklift,
  Handshake, Hotel, PackageOpen, PencilRuler, Truck, Users, Wine, Wrench,
} from "lucide-react";
import type { B2BContent, BuyerBrief } from "./content/b2b";
import styles from "./BuyerBriefDemo.module.css";

const illustrations = {
  construction: Building2, trade: Handshake, machining: Factory, wholesale: Forklift,
  maintenance: Wrench, logistics: Truck, packaging: PackageOpen, engineering: PencilRuler,
  facilities: Hotel, it: Cpu, recruitment: Users, food: Wine,
};

type Props = {
  labels: B2BContent["demo"];
  sectors: { title: string; brief: BuyerBrief }[];
  contactHref: string;
};

export function BuyerBriefDemo({ labels, sectors, contactHref }: Props) {
  const [sectorIndex, setSectorIndex] = useState(0);
  const [taskIndex, setTaskIndex] = useState(0);
  const [scopeIndex, setScopeIndex] = useState(0);
  const [handoff, setHandoff] = useState(false);
  const selectRef = useRef<HTMLSelectElement>(null);
  const receiptRef = useRef<HTMLHeadingElement>(null);
  const { title, brief } = sectors[sectorIndex];
  const Illustration = illustrations[brief.industry];
  const fields = [
    { name: "task", label: brief.task, options: brief.tasks, index: taskIndex, change: setTaskIndex },
    { name: "scope", label: brief.scope, options: brief.scopes, index: scopeIndex, change: setScopeIndex },
  ];

  function showDelivery(delivered: boolean) {
    setHandoff(delivered);
    requestAnimationFrame(() => {
      const target = delivered ? receiptRef.current : selectRef.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: window.matchMedia("(max-width: 849px)").matches ? "start" : "nearest" });
    });
  }

  return (
    <div className={styles.demo} data-buyer-demo>
      <div className={styles.controls}>
        <p className={styles.label}><Boxes size={16} aria-hidden />{labels.label}</p>
        <h3 className={styles.title}>{labels.title}</h3>
        <label className={styles.selectLabel}>
          {labels.sector}
          <select ref={selectRef} value={sectorIndex} onChange={(event) => {
            setSectorIndex(Number(event.target.value));
            setTaskIndex(0);
            setScopeIndex(0);
            setHandoff(false);
          }}>
            {sectors.map(({ title, brief: item }, index) => <option key={item.industry} value={index}>{title}</option>)}
          </select>
        </label>
        {fields.map((field) => (
          <fieldset key={field.name} className={styles.field}>
            <legend>{field.label}</legend>
            <div className={styles.options}>
              {field.options.map((option, index) => (
                <label key={option}>
                  <input type="radio" name={`brief-${field.name}`} checked={field.index === index}
                    onChange={() => { field.change(index); setHandoff(false); }} />
                  {option}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <button type="button" className={styles.action} onClick={() => showDelivery(true)}>
          {labels.show}<ArrowRight size={17} aria-hidden />
        </button>
      </div>
      <div className={styles.desk} data-handoff={handoff}>
        <article className={styles.paper}>
          <header className={styles.paperHeader}>
            {handoff ? <ClipboardCheck aria-hidden size={18} /> : <FileText aria-hidden size={18} />}
            <h4 ref={receiptRef} tabIndex={-1}>{handoff ? labels.handoff : labels.preview}</h4>
          </header>
          <div className={styles.drawing} aria-hidden>
            <div key={brief.industry} className={styles.symbol}><Illustration size={58} strokeWidth={1.15} /></div>
          </div>
          <p className={styles.route}>{title}</p>
          <dl className={styles.items}>
            {fields.map(({ name, label, options, index }) => (
              <div key={name}><dt>{label}</dt><dd key={options[index]}>{options[index]}</dd></div>
            ))}
          </dl>
          {handoff && <div className={styles.delivery}>
            <p>{labels.team}</p><strong>{brief.team}</strong>
          </div>}
        </article>
        {handoff && <div className={styles.next}>
          <button type="button" onClick={() => showDelivery(false)}>{labels.edit}</button>
          <a href={contactHref}>{labels.contact}<ArrowUpRight size={16} aria-hidden /></a>
        </div>}
      </div>
    </div>
  );
}
