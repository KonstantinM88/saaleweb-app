import { Building2, Container, Factory } from "lucide-react";
import type { B2BContent } from "./content/b2b";
import styles from "./B2BShowcase.module.css";

const models = [
  { id: "construction", icon: Building2, pieces: ["tower", "wing", "annex"] },
  { id: "distribution", icon: Container, pieces: ["pallet", "crate", "carton", "parcel"] },
  { id: "production", icon: Factory, pieces: ["bed", "fixture", "part"] },
] as const;

export function B2BShowcase({ showcase }: { showcase: B2BContent["showcase"] }) {
  return (
    <fieldset className={styles.showcase}>
      <legend className="sr-only">{showcase.label}</legend>
      <p className={styles.caption} aria-hidden>{showcase.label}</p>
      <div className={styles.choices}>
        {models.map(({ id, icon: Icon }, index) => (
          <label key={id} className={styles.choice}>
            <input id={`b2b-choice-${id}`} className="sr-only" type="radio" name="b2b-example" defaultChecked={index === 0} aria-controls={`b2b-scene-${id}`} />
            <Icon size={16} aria-hidden />{showcase.scenes[id].label}
          </label>
        ))}
      </div>
      {models.map(({ id, pieces }) => (
        <figure id={`b2b-scene-${id}`} key={id} className={styles.panel} data-model={id}>
          <div className={styles.stage} aria-hidden="true">
            <div className={styles.table}>
              <div className={styles.grid} />
              {pieces.map((piece) => (
                <div key={piece} className={`${styles.solid} ${styles[piece]}`}>
                  <i className={styles.lid} /><i className={styles.front} /><i className={styles.right} />
                  <i className={styles.back} /><i className={styles.left} />
                </div>
              ))}
            </div>
          </div>
          <figcaption className={styles.story}>
            <strong>{showcase.scenes[id].title}</strong>
            <p>{showcase.scenes[id].text}</p>
          </figcaption>
        </figure>
      ))}
    </fieldset>
  );
}
