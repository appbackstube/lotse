import { useLayoutEffect, useRef, useState, type RefObject } from "react";

export function useChatPagination(
  messages: { id: string }[],
  searchId: string | undefined,
  scrollRef: RefObject<HTMLDivElement | null>,
  followChatRef: RefObject<boolean>,
) {
  const [firstVisibleId, setFirstVisibleId] = useState(
    () => messages[Math.max(0, messages.length - 20)]?.id,
  );
  const previousHeight = useRef<number | null>(null);
  const firstVisibleIndex = firstVisibleId
    ? messages.findIndex((entry) => entry.id === firstVisibleId)
    : -1;
  const searchIndex = searchId ? messages.findIndex((entry) => entry.id === searchId) : -1;
  const startIndex = Math.min(
    firstVisibleIndex < 0 ? Math.max(0, messages.length - 20) : firstVisibleIndex,
    searchIndex < 0 ? messages.length : searchIndex,
  );
  const loadEarlierMessages = () => {
    if (!startIndex || !scrollRef.current || previousHeight.current !== null) return;
    followChatRef.current = false;
    previousHeight.current = scrollRef.current.scrollHeight;
    setFirstVisibleId(messages[Math.max(0, startIndex - 20)]?.id);
  };
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (scroll && previousHeight.current !== null)
      scroll.scrollTop += scroll.scrollHeight - previousHeight.current;
    previousHeight.current = null;
  }, [firstVisibleId, scrollRef]);
  return { startIndex, loadEarlierMessages };
}
