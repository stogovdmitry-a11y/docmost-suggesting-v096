import React from "react";
import { Button, Indicator, Popover, Tabs } from "@mantine/core";
import { IconLock, IconWorld } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { extractPageSlugId } from "@/lib";
import { usePageQuery } from "@/features/page/queries/page-query";
import { useShareForPageQuery } from "@/features/share/queries/share-query";
import ShareModal from "@/features/share/components/share-modal";
import { PageAccessPanel } from "./page-access-panel";

export function CustomPageShare({ readOnly }: { readOnly?: boolean }) {
  const { t } = useTranslation();
  const { pageSlug } = useParams();
  const { data: page } = usePageQuery({ pageId: extractPageSlugId(pageSlug) });
  const { data: share } = useShareForPageQuery(page?.id);
  return (
    <Popover width={520} position="bottom-end" shadow="md" withArrow>
      <Popover.Target>
        <Button
          size="compact-sm"
          color="dark"
          variant="subtle"
          leftSection={
            <Indicator
              color={page?.permissions?.hasRestriction ? "red" : "green"}
              disabled={!page?.permissions?.hasRestriction && !share?.isPublic}
              offset={5}
              withBorder
            >
              {page?.permissions?.hasRestriction ? (
                <IconLock size={19} />
              ) : (
                <IconWorld size={19} />
              )}
            </Indicator>
          }
        >
          {t("Share")}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Tabs defaultValue="access">
          <Tabs.List>
            <Tabs.Tab value="access">{t("Access")}</Tabs.Tab>
            <Tabs.Tab value="publish">{t("Publish")}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="access">
            {page?.id && <PageAccessPanel pageId={page.id} />}
          </Tabs.Panel>
          <Tabs.Panel value="publish" pt="sm">
            <ShareModal contentOnly readOnly={!!readOnly} />
          </Tabs.Panel>
        </Tabs>
      </Popover.Dropdown>
    </Popover>
  );
}
