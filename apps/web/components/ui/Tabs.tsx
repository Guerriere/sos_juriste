"use client";

import {
  useCallback,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  content: ReactNode;
}

export interface TabsProps {
  tabs: TabItem[];
  ariaLabel: string;
  defaultTabId?: string;
  activeTabId?: string;
  onChange?: (tabId: string) => void;
  /** Nom du paramètre d'URL synchronisé (ex. "tab"). */
  syncUrlParam?: string;
  className?: string;
}

const URL_CHANGE_EVENT = "sos-juriste-tab-url-change";

function subscribeToUrlChange(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(URL_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(URL_CHANGE_EVENT, callback);
  };
}

export function Tabs({
  tabs,
  ariaLabel,
  defaultTabId,
  activeTabId,
  onChange,
  syncUrlParam,
  className = "",
}: TabsProps) {
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const fallbackId = defaultTabId ?? tabs[0]?.id ?? "";

  const [internalTabId, setInternalTabId] = useState(fallbackId);

  const urlTabId = useSyncExternalStore(
    subscribeToUrlChange,
    () => {
      if (!syncUrlParam || typeof window === "undefined") return null;
      return new URLSearchParams(window.location.search).get(syncUrlParam);
    },
    () => null,
  );

  const isUrlValid =
    urlTabId !== null && tabs.some((tab) => tab.id === urlTabId);

  const currentTabId =
    activeTabId ?? (isUrlValid ? urlTabId : internalTabId) ?? fallbackId;

  const selectTab = useCallback(
    (tabId: string, shouldFocus = false) => {
      if (activeTabId === undefined) {
        setInternalTabId(tabId);
      }

      if (syncUrlParam && typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set(syncUrlParam, tabId);
        window.history.replaceState(null, "", url.toString());
        window.dispatchEvent(new Event(URL_CHANGE_EVENT));
      }

      onChange?.(tabId);

      if (shouldFocus) {
        const index = tabs.findIndex((tab) => tab.id === tabId);
        if (index >= 0) {
          tabRefs.current[index]?.focus();
        }
      }
    },
    [activeTabId, onChange, syncUrlParam, tabs],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = tabs.length;
    if (count === 0) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % count;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = count - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = tabs[nextIndex];
      if (nextTab) {
        selectTab(nextTab.id, true);
      }
    }
  };

  return (
    <div className={className}>
      <div role="tablist" aria-label={ariaLabel} className="ui-tablist">
        {tabs.map((tab, index) => {
          const isSelected = tab.id === currentTabId;
          const tabButtonId = `${baseId}-tab-${tab.id}`;

          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={tabButtonId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => selectTab(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className="ui-tab"
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" ? (
                <span className="tabular-nums rounded-full bg-neutral-bg px-2 py-0.5 text-sm leading-5 text-muted">
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => {
        const isSelected = tab.id === currentTabId;
        const tabButtonId = `${baseId}-tab-${tab.id}`;

        return (
          <div
            key={tab.id}
            role="tabpanel"
            aria-labelledby={tabButtonId}
            hidden={!isSelected}
          >
            <div className="pt-4">{tab.content}</div>
          </div>
        );
      })}
    </div>
  );
}
