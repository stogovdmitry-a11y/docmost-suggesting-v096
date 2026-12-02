import React, { useState } from "react";
import {
  Alert,
  Anchor,
  Button,
  Group,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import api from "@/lib/api-client";
import { MultiMemberSelect } from "@/features/space/components/multi-member-select";
import { usePageQuery } from "@/features/page/queries/page-query";
import { buildPageUrl } from "@/features/page/page.utils";
import { Link, useParams } from "react-router-dom";

type Member = {
  id: string;
  type: "user" | "group";
  name: string;
  role: "reader" | "writer";
};
type AccessInfo = {
  level: "inherit" | "open" | "restricted";
  restricted: boolean;
  ancestor: { pageId: string } | null;
  canManage: boolean;
  members: {
    items: Member[];
    meta: { hasNextPage: boolean; nextCursor: string | null } | null;
  };
};

function InheritedAccess({ pageId }: { pageId: string }) {
  const { t } = useTranslation();
  const { spaceSlug } = useParams();
  const { data: parent } = usePageQuery({ pageId });
  return (
    <Alert>
      {t("This page inherits access from")}{" "}
      {parent && (
        <Anchor
          component={Link}
          to={buildPageUrl(spaceSlug, parent.slugId, parent.title)}
        >
          {parent.title || t("untitled")}
        </Anchor>
      )}
    </Alert>
  );
}

export function PageAccessPanel({ pageId }: { pageId: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [role, setRole] = useState<string | null>("reader");
  const [error, setError] = useState(false);
  const [cursor, setCursor] = useState<string | undefined>();
  const [previous, setPrevious] = useState<Array<string | undefined>>([]);
  const key = ["custom-page-access", pageId, cursor];
  const info = useQuery({
    queryKey: key,
    queryFn: async () =>
      (await api.post<AccessInfo>("/page-access/info", { pageId, cursor }))
        .data,
    enabled: !!pageId,
  });
  const update = useMutation({
    mutationFn: async (action: {
      path: string;
      body: Record<string, unknown>;
    }) => api.post(`/page-access/${action.path}`, { pageId, ...action.body }),
    onSuccess: async () => {
      setError(false);
      setCursor(undefined);
      setPrevious([]);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["custom-page-access", pageId] }),
        client.invalidateQueries({ queryKey: ["pages"] }),
        client.invalidateQueries({ queryKey: ["sidebar-pages"] }),
        client.invalidateQueries({ queryKey: ["root-sidebar-pages"] }),
        client.invalidateQueries({ queryKey: ["breadcrumbs"] }),
        client.invalidateQueries({ queryKey: ["share-for-page"] }),
      ]);
    },
    onError: () => setError(true),
  });
  const changeMember = async (member: string, newRole: string) => {
    const split = member.indexOf("-");
    await update.mutateAsync({
      path: "member",
      body: {
        type: member.slice(0, split),
        memberId: member.slice(split + 1),
        role: newRole,
      },
    });
  };
  if (info.isLoading) return <Text size="sm">{t("Loading...")}</Text>;
  if (info.isError || !info.data)
    return <Alert color="red">{t("Failed to load page permissions")}</Alert>;
  const access = info.data;
  return (
    <Stack gap="sm" mt="sm">
      {error && (
        <Alert color="red">{t("Failed to update page permissions")}</Alert>
      )}
      {access.ancestor && <InheritedAccess pageId={access.ancestor.pageId} />}
      <Select
        comboboxProps={{ withinPortal: false }}
        label={t("Page access")}
        value={access.level}
        data={[
          { value: "inherit", label: t("Inherit from parent") },
          { value: "open", label: t("Open") },
          { value: "restricted", label: t("Restricted") },
        ]}
        disabled={!access.canManage || update.isPending}
        onChange={(level) =>
          level && update.mutate({ path: "level", body: { level } })
        }
      />
      {access.level === "inherit" && (
        <Text size="sm" c="dimmed">
          {t(
            "Uses the nearest parent access rule, or space permissions if none is set.",
          )}
        </Text>
      )}
      {access.level !== "inherit" && (
        <Text size="xs" c="dimmed">
          {t(
            "This page uses its own access rule. Children inherit it unless they have their own rule.",
          )}
        </Text>
      )}
      {access.level === "open" && (
        <Text size="sm" c="dimmed">
          {t(
            "All space members can access this page according to their space role.",
          )}
        </Text>
      )}
      {access.restricted && access.canManage && (
        <>
          <Text size="xs" c="dimmed">
            {t("Page access applies only to members of this space.")}
          </Text>
          {access.members.items.map((member) => (
            <Group
              key={`${member.type}-${member.id}`}
              justify="space-between"
              wrap="nowrap"
            >
              <Text size="sm" lineClamp={1}>
                {member.name} {member.type === "group" ? `(${t("Group")})` : ""}
              </Text>
              <Select
                comboboxProps={{ withinPortal: false }}
                w={150}
                value={member.role}
                disabled={update.isPending}
                data={[
                  { value: "reader", label: t("Can view") },
                  { value: "writer", label: t("Can edit") },
                  { value: "remove", label: t("Remove") },
                ]}
                onChange={(value) =>
                  value &&
                  changeMember(`${member.type}-${member.id}`, value).catch(
                    () => {},
                  )
                }
              />
            </Group>
          ))}
          {(previous.length > 0 || access.members.meta?.hasNextPage) && (
            <Group>
              <Button
                size="xs"
                variant="subtle"
                disabled={!previous.length}
                onClick={() => {
                  setCursor(previous[previous.length - 1]);
                  setPrevious(previous.slice(0, -1));
                }}
              >
                {t("Previous")}
              </Button>
              <Button
                size="xs"
                variant="subtle"
                disabled={!access.members.meta?.hasNextPage}
                onClick={() => {
                  setPrevious([...previous, cursor]);
                  setCursor(access.members.meta?.nextCursor || undefined);
                }}
              >
                {t("Next")}
              </Button>
            </Group>
          )}
          <MultiMemberSelect
            value={selected}
            onChange={setSelected}
            withinPortal={false}
          />
          <Group align="end">
            <Select
              comboboxProps={{ withinPortal: false }}
              value={role}
              onChange={(value) =>
                setRole(value == null ? null : String(value))
              }
              data={[
                { value: "reader", label: t("Can view") },
                { value: "writer", label: t("Can edit") },
              ]}
            />
            <Button
              disabled={!selected.length || !role}
              loading={update.isPending}
              onClick={async () => {
                try {
                  for (const member of selected)
                    await changeMember(member, role!);
                  setSelected([]);
                } catch {
                  /* mutation shows an error */
                }
              }}
            >
              {t("Add")}
            </Button>
          </Group>
        </>
      )}
    </Stack>
  );
}
