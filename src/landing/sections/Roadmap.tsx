import data from "../../content/roadmap.json";
import { Reveal } from "../reveal";

type Item = { title: string; detail: string; learn: string };
type Column = { id: string; label: string; items: Item[] };

const columns = data.columns as Column[];

export function Roadmap() {
  return (
    <section className="section roadSection" id="roadmap">
      <div className="wrap">
        <p className="kicker">Roadmap</p>
        <h2>A direction, not a contract.</h2>
        <p>{data.note}</p>
        <Reveal className="roadGrid">
          {columns.map((column) => (
            <div key={column.id} className="roadCol" data-todo={column.id !== "shipped" ? "true" : undefined}>
              <h3>{column.label}</h3>
              <ul>
                {column.items.map((item) => (
                  <li key={`${column.id}-${item.title}`}>
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                    {item.learn ? <a href={`/learn/${item.learn}`}>Learn</a> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
