import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import { readImageFile } from "../engine/images";
import { focusWorld, searchText } from "../engine/layout";
import { getHistoryEpoch, subscribeHistory } from "../engine/history";
import { getPersistEpoch, subscribePersist } from "../engine/persist";
import { getSelectionEpoch, subscribeSelection } from "../engine/scene";
import { setSelection } from "../engine/selection";
import type { Tool } from "../engine/types";
import { SelectionBar } from "./SelectionBar";
import { useUI } from "./store";
import { BottomBar } from "./chrome/BottomBar";
import { Hint } from "./chrome/Hint";
import { PanelHost } from "./chrome/PanelHost";
import { ShapedToast } from "./chrome/ShapedToast";
import { applyChromeBottom, safeAreaInsetBottom, useChrome } from "./chrome/useChrome";
import { RadialToolbar } from "./radial/RadialToolbar";
import { radialIsActive } from "./radial/useRadial";
import styles from "./chrome/chrome.module.css";

export function Toolbar() {
  const chrome = useChrome();
  const tool = useUI((s) => s.tool);
  const selectMode = useUI((s) => s.selectMode);
  const pickImageNonce = useUI((s) => s.pickImageNonce);
  const searchOpen = useUI((s) => s.searchOpen);
  const setTool = useUI((s) => s.setTool);
  const setPendingImage = useUI((s) => s.setPendingImage);
  const requestPickImage = useUI((s) => s.requestPickImage);
  const sheetSnap = useUI((s) => s.sheetSnap);
  const panelOpen = useUI((s) => s.panelOpen);
  const radialPref = useUI((s) => s.radialPref);
  const radialOn = radialIsActive(radialPref, chrome);
  useSyncExternalStore(subscribeHistory, getHistoryEpoch, getHistoryEpoch);
  useSyncExternalStore(subscribePersist, getPersistEpoch, getPersistEpoch);
  useSyncExternalStore(subscribeSelection, getSelectionEpoch, getSelectionEpoch);
  const fileRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (pickImageNonce === 0) return;
    fileRef.current?.click();
  }, [pickImageNonce]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observed = new Set<Element>();
    const ro = new ResizeObserver(() => apply());
    const watch = (el: Element | null): void => {
      if (!el || observed.has(el)) return;
      observed.add(el);
      ro.observe(el);
    };
    const apply = (): void => {
      const bar = barRef.current;
      const barH = radialOn || !bar ? 0 : Math.round(bar.getBoundingClientRect().height);
      document.documentElement.style.setProperty("--bar-height", `${barH}px`);

      const sheet = root.querySelector<HTMLElement>("[data-chrome-sheet]");
      const peekH = sheet ? Math.round(sheet.getBoundingClientRect().height) : 0;
      document.documentElement.style.setProperty("--peek-height", `${peekH}px`);

      const hint = root.querySelector<HTMLElement>("#chrome-hint");
      const search = root.querySelector<HTMLElement>("[data-chrome-search]");
      watch(bar);
      watch(hint);
      watch(search);
      watch(sheet);
      const hintH = hint ? Math.round(hint.getBoundingClientRect().height) : 0;
      const searchH = search ? Math.round(search.getBoundingClientRect().height) : 0;
      const floatH = Math.max(hintH, searchH);
      const safe = chrome.barMode === "floating" ? safeAreaInsetBottom() : 0;
      applyChromeBottom({
        bar: barH,
        hint: floatH,
        peek: peekH,
        safe,
        reduceMotion: chrome.reduceMotion,
      });
    };
    apply();
    const mo = new MutationObserver(apply);
    mo.observe(root, { childList: true });
    window.addEventListener("resize", apply);
    window.visualViewport?.addEventListener("resize", apply);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", apply);
      window.visualViewport?.removeEventListener("resize", apply);
    };
  }, [chrome.reduceMotion, chrome.barMode, chrome.panelMode, sheetSnap, panelOpen, searchOpen, tool, radialOn]);

  const pickTool = (id: Tool): void => {
    if (id === "image") requestPickImage();
    else setTool(tool === id && id === "text" ? "select" : id);
  };

  const onPickFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const pending = await readImageFile(file);
    if (!pending) return;
    setPendingImage(pending);
    setTool("image");
  };

  const runSearch = (event: FormEvent): void => {
    event.preventDefault();
    const hits = searchText(query);
    const hit = hits[0];
    if (!hit) return;
    setSelection([hit.id]);
    focusWorld(hit.x, hit.y);
  };

  return (
    <div
      className={styles.root}
      ref={rootRef}
      data-pointer={chrome.pointer}
      data-panel={chrome.panelMode}
      data-radial={radialOn ? "on" : "off"}
    >
      <input
        ref={fileRef}
        className={styles.file}
        type="file"
        accept="image/*"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => void onPickFile(event)}
      />
      {chrome.panelMode === "sheet" ? null : <SelectionBar />}
      <PanelHost chrome={chrome} />
      {searchOpen ? (
        <form className={styles.search} data-chrome-search="" onSubmit={runSearch}>
          <input
            ref={searchRef}
            className={styles.searchInput}
            type="search"
            placeholder="Find label or note"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search canvas text"
          />
          <button type="submit" className={styles.clusterBtn}>
            Find
          </button>
        </form>
      ) : (
        <Hint key={`${tool}:${selectMode}`} chrome={chrome} />
      )}
      <ShapedToast chrome={chrome} />
      {radialOn ? null : <BottomBar chrome={chrome} barRef={barRef} onPickTool={pickTool} />}
      <RadialToolbar chrome={chrome} />
    </div>
  );
}
