import { useEffect, useState } from "react";
import {
  Button,
  Group,
  Modal,
  Paper,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Editor } from "@tiptap/react";
import api from "@/lib/api-client";
import { useTranslation } from "react-i18next";
import { useAtom } from "jotai";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { suggestionDraftAtom } from "./suggestion-selection";
import { getSuggestionRange } from "./suggestion-highlight";
import "./suggestion-highlight.css";

const suggestionHighlightKey = new PluginKey("page-suggestion-highlight");
const emptySuggestions: Suggestion[] = [];

type Suggestion = {
  id: string;
  authorId: string;
  originalText: string;
  replacementText: string;
  status: string;
  selection: { anchor: object; head: object };
};

export function SuggestionPanel({
  editor,
  pageId,
  canReview,
}: {
  editor: Editor;
  pageId: string;
  canReview: boolean;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [draft, setDraft] = useAtom(suggestionDraftAtom);
  const [replacement, setReplacement] = useState("");
  const [busy, setBusy] = useState(false);
  const { data } = useQuery<Suggestion[]>({
    queryKey: ["suggestions", pageId],
    queryFn: async () => (await api.post("/suggestions/list", { pageId })).data,
    refetchInterval: 10000,
  });
  const pending = (data ?? emptySuggestions).filter(
    (s) => s.status === "pending",
  );

  useEffect(() => {
    editor.registerPlugin(
      new Plugin({
        key: suggestionHighlightKey,
        props: {
          decorations(state) {
            const decorations = pending.flatMap((suggestion) => {
              const range = getSuggestionRange(state, suggestion);
              return range
                ? [
                    Decoration.inline(range.from, range.to, {
                      class: "page-suggestion-highlight",
                      "data-suggestion-id": suggestion.id,
                      title: t("Suggestion pending review"),
                    }),
                  ]
                : [];
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    );
    return () => {
      editor.unregisterPlugin(suggestionHighlightKey);
    };
  }, [editor, data, t]);

  useEffect(
    () => () => {
      setDraft(null);
    },
    [pageId, setDraft],
  );

  const submit = async () => {
    if (!draft || replacement === draft.originalText) return;
    setBusy(true);
    try {
      await api.post("/suggestions/create", {
        pageId,
        ...draft,
        replacementText: replacement,
      });
      await client.invalidateQueries({ queryKey: ["suggestions", pageId] });
      setDraft(null);
      setReplacement("");
    } catch {
      notifications.show({
        message: t("Could not save suggestion"),
        color: "red",
      });
    } finally {
      setBusy(false);
    }
  };

  const review = async (
    suggestionId: string,
    decision: "accepted" | "rejected",
  ) => {
    setBusy(true);
    try {
      await api.post("/suggestions/review", { suggestionId, decision });
      await client.invalidateQueries({ queryKey: ["suggestions", pageId] });
    } catch {
      notifications.show({
        message: t("The selected text may have changed. Review it manually."),
        color: "red",
      });
    } finally {
      setBusy(false);
    }
  };

  const showInText = (suggestion: Suggestion) => {
    const range = getSuggestionRange(editor.state, suggestion);
    const highlight = editor.view.dom.querySelector<HTMLElement>(
      `[data-suggestion-id="${suggestion.id}"]`,
    );
    if (!range || !highlight) {
      notifications.show({
        message: t("The selected text may have changed. Review it manually."),
        color: "red",
      });
      return;
    }
    editor.chain().focus(range.from, { scrollIntoView: false }).run();
    highlight.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <Stack gap="xs" my="sm" className="print-hide">
      <Group justify="space-between">
        <Text size="sm" fw={600}>
          {t("Suggestions")} ({pending.length})
        </Text>
      </Group>
      {pending.map((s) => (
        <Paper key={s.id} withBorder p="xs">
          <Text size="xs" c="dimmed">
            {s.originalText} → {s.replacementText || t("(remove)")}
          </Text>
          <Group gap="xs" mt="xs">
            {canReview && (
              <>
                <Button
                  size="xs"
                  disabled={busy}
                  onClick={() => review(s.id, "accepted")}
                >
                  {t("Accept")}
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  disabled={busy}
                  onClick={() => review(s.id, "rejected")}
                >
                  {t("Reject")}
                </Button>
              </>
            )}
            <Button
              size="xs"
              variant="light"
              ml="auto"
              onClick={() => showInText(s)}
            >
              {t("Show in text")}
            </Button>
          </Group>
        </Paper>
      ))}
      <Modal
        opened={!!draft}
        onClose={() => setDraft(null)}
        title={t("Suggest a replacement")}
      >
        <Text size="sm" mb="sm">
          {t("Selected")}: {draft?.originalText}
        </Text>
        <Textarea
          label={t("Replacement")}
          value={replacement}
          onChange={(event) => setReplacement(event.currentTarget.value)}
        />
        <Button mt="md" loading={busy} onClick={submit}>
          {t("Send suggestion")}
        </Button>
      </Modal>
    </Stack>
  );
}
