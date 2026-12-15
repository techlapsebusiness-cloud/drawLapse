import { useEffect, useRef, useState } from "react";
import {
  deleteLibraryDocument,
  duplicateLibraryDocument,
  getDocId,
  listDocuments,
  newDocument,
  openLibraryDocument,
  renameLibraryDocument,
  type DocMeta,
} from "../engine/persist";
import { useUI } from "./store";
import { useFocusTrap } from "./useFocusTrap";
import styles from "./AccountSheet.module.css";
import local from "./DocumentsSheet.module.css";

export function DocumentsSheet() {
  const open = useUI((s) => s.documentsOpen);
  const setOpen = useUI((s) => s.setDocumentsOpen);
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const [busy, setBusy] = useState("");
  const current = getDocId();
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open);

  const refresh = async (): Promise<void> => {
    setDocs(await listDocuments());
  };

  useEffect(() => {
    if (!open) return;
    void refresh();
  }, [open]);

  if (!open) return null;

  return (
    <div ref={dialogRef} className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="docs-title">
      <div className={`${styles.panel} ${local.wide}`}>
        <div className={styles.head}>
          <h2 id="docs-title">Documents</h2>
          <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close">
            Close
          </button>
        </div>
        <p className={styles.email}>Drawings stay on this device.</p>
        <div className={local.actions}>
          <button
            type="button"
            className={styles.primary}
            disabled={Boolean(busy)}
            onClick={() => {
              newDocument();
              void refresh();
              setOpen(false);
            }}
          >
            New
          </button>
        </div>
        <ul className={local.grid}>
          {docs.length === 0 ? <li className={local.empty}>No saved drawings yet.</li> : null}
          {docs.map((doc) => (
            <li key={doc.id} className={local.card} data-current={doc.id === current ? "1" : "0"}>
              <button
                type="button"
                className={local.thumb}
                onClick={() => {
                  void openLibraryDocument(doc.id).then(() => setOpen(false));
                }}
              >
                {doc.thumbnail ? <img src={doc.thumbnail} alt="" /> : <span>No preview</span>}
              </button>
              <input
                className={local.name}
                defaultValue={doc.name}
                aria-label="Document name"
                onBlur={(event) => {
                  const name = event.target.value.trim() || "untitled";
                  if (name !== doc.name) void renameLibraryDocument(doc.id, name).then(refresh);
                }}
              />
              <div className={local.row}>
                <button
                  type="button"
                  className={styles.ghost}
                  disabled={Boolean(busy)}
                  onClick={() => {
                    setBusy(doc.id);
                    void duplicateLibraryDocument(doc.id).then(() => {
                      setBusy("");
                      void refresh();
                    });
                  }}
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  className={styles.ghost}
                  disabled={Boolean(busy)}
                  onClick={() => {
                    if (!window.confirm("Delete this drawing?")) return;
                    setBusy(doc.id);
                    void deleteLibraryDocument(doc.id).then(() => {
                      setBusy("");
                      void refresh();
                    });
                  }}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
