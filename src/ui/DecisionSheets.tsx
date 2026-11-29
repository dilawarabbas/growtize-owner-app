import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import {
  ACTION_SHORT,
  ACTION_TONE,
  actionKind,
  approvalAmount,
  approvalRef,
  approveRequest,
  decisionProblem,
  getApproval,
  invalidateAfterDecision,
  reasonNote,
  rejectReasons,
  rejectRequest,
  type ApprovalAction,
  type ApprovalDecision,
  type ApprovalRow,
  type Inbox,
  type InboxKind,
} from '@/api/approvals';
import { getOrder, paymentLabel, stateLabel, type OrderPage } from '@/api/orders';
import { ago, date, dateTime, rs, toNumber } from '@/lib/format';
import { AppBar, Button, Card, Chip, Divider, Empty, ErrorState, KV, Loading, Pill, Row, Screen, Sheet, Stack } from '@/ui/components';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { colors, fonts, radius, TOUCH, type Tone } from '@/ui/theme';


export const STATUS_LABEL: Record<ApprovalRow['status'], string> = { pending: 'Waiting', approved: 'Approved', rejected: 'Rejected', expired: 'Expired' };
export const STATUS_TONE: Record<ApprovalRow['status'], Tone> = { pending: 'warn', approved: 'ok', rejected: 'bad', expired: 'muted' };

/* ---------- shared sheets (also used by Approvals, Price batch and Stock repair) ---------- */

/**
 * Reject with a reason (RejectSheet in the design): reason chips fill in the note; the note is required for approval
 * requests (at most 400 characters), optional for a stock repair, and not asked for a price batch (discard takes none).
 */
export function RejectSheet({ visible, onClose, title, sub, kind, note, busy, error, onReject, confirmLabel = 'Reject' }: {
  visible: boolean;
  onClose: () => void;
  title: string;
  sub: string;
  kind: InboxKind;
  note: 'required' | 'optional' | 'none';
  busy?: boolean;
  error?: string | null;
  onReject: (note: string) => void;
  confirmLabel?: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState('');
  useEffect(() => {
    if (visible) {
      setPicked(null);
      setText('');
    }
  }, [visible]);
  const trimmed = text.trim();
  const can = note !== 'required' || trimmed.length > 0;
  return (
    <Sheet visible={visible} onClose={busy ? () => undefined : onClose} label={title}>
      <Stack gap={4}>
        <T v="h2" style={{ fontSize: 20, lineHeight: 26 }}>{title}</T>
        <T v="sm" muted>{sub}</T>
      </Stack>
      {note !== 'none' ? (
        <>
          <Row wrap gap={8}>
            {rejectReasons(kind).map((label) => (
              <Chip
                key={label}
                label={label}
                on={picked === label}
                onPress={() => {
                  setPicked(label);
                  setText(reasonNote(label).slice(0, 400));
                }}
              />
            ))}
          </Row>
          <Stack gap={6}>
            <T v="sm" b nativeID="reject-note-label">{note === 'required' ? 'Note (required)' : 'Note (optional)'}</T>
            <TextInput
              value={text}
              onChangeText={(s) => setText(s.slice(0, 400))}
              maxLength={400}
              multiline
              accessibilityLabel={note === 'required' ? 'Note, required' : 'Note, optional'}
              accessibilityLabelledBy="reject-note-label"
              placeholder="Why, in a few words"
              placeholderTextColor={colors.faint}
              style={{ minHeight: 88, maxHeight: 160, borderWidth: 1, borderColor: colors.line2, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.regular, fontSize: 15, color: colors.fg, textAlignVertical: 'top', backgroundColor: colors.surface }}
            />
            <T v="xs" muted num>{`${text.length} / 400`}</T>
          </Stack>
        </>
      ) : null}
      {error ? <T v="sm" tone="bad" accessibilityRole="alert">{error}</T> : null}
      <Row gap={8}>
        <Button title="Cancel" kind="secondary" flex={1} disabled={busy} onPress={onClose} />
        <Button title={confirmLabel} kind="dangerFill" flex={1} busy={busy} disabled={!can} onPress={() => onReject(trimmed)} />
      </Row>
    </Sheet>
  );
}

/** The outcome of a decision: approved (green tick), expired (amber) or rejected. */
export function ResultSheet({ visible, onClose, tone, title, detail, action, onAction }: {
  visible: boolean;
  onClose: () => void;
  tone: 'ok' | 'warn' | 'bad';
  title: string;
  detail: string;
  action: string;
  onAction: () => void;
}) {
  const bg = tone === 'ok' ? colors.okSoft : tone === 'warn' ? colors.warnSoft : colors.badSoft;
  const fg = tone === 'ok' ? colors.ok : tone === 'warn' ? colors.warn : colors.bad;
  return (
    <Sheet visible={visible} onClose={onClose} label={title}>
      <Stack gap={10} style={{ alignItems: 'center', paddingVertical: 8 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={tone === 'ok' ? 'check' : 'alert'} size={36} color={fg} strokeWidth={2.4} />
        </View>
        <T v="h2" center style={{ fontSize: 20, lineHeight: 26 }} accessibilityRole="header">{title}</T>
        {detail ? <T v="sm" muted center>{detail}</T> : null}
      </Stack>
      <Button title={action} full onPress={onAction} />
    </Sheet>
  );
}
