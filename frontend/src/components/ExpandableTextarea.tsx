'use client';

import { useRef, useState, type ComponentPropsWithRef } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { cn } from '@/lib/utils';
import { Button, Modal, textareaClasses, useFieldControl } from '@/components/ui';

interface Props extends Omit<ComponentPropsWithRef<'textarea'>, 'title'> {
    /** Title of the full-screen editor (translated), usually the field's label. */
    title?: string;
    /** Marks the field invalid. Inside a Field, its `error` does this. */
    invalid?: boolean;
    /** Whether the full-screen editor is open (controlled). Pair it with `onExpandedChange`. */
    expanded?: boolean;
    /** Called with true when the editor should open, false when it closes (Esc, scrim, the collapse button). */
    onExpandedChange?: (expanded: boolean) => void;
    /**
     * Don't draw the "full screen" button under the textarea. Pass it when an
     * <ExpandButton> in the Field's `labelAction` opens the editor instead.
     */
    hideExpandButton?: boolean;
}

/**
 * Textarea for long text (agent instructions) that also opens in a
 * full-screen editor. The editor is a Modal backed by the same value, so
 * edits in either view stay in sync. Works inside <Field> like Textarea
 * (label, hint, error, required). `className` is for layout only.
 *
 * Inside a Field, put the button on the label row, so the hint stays right
 * under the textarea (like "Lupa kata sandi?" on the password field):
 *
 *   const [open, setOpen] = useState(false);
 *   <Field label={t('form.instructionsLabel')} hint={t('form.instructionsHint')}
 *          labelAction={<ExpandButton title={t('form.instructionsLabel')} onClick={() => setOpen(true)} />}>
 *       <ExpandableTextarea title={t('form.instructionsLabel')} expanded={open} onExpandedChange={setOpen} hideExpandButton
 *                           rows={6} value={prompt} onChange={e => setPrompt(e.target.value)} />
 *   </Field>
 *
 * Without those props it draws the button under the textarea itself, which
 * puts it between the textarea and the Field's hint: use that only without
 * a hint.
 */
export default function ExpandableTextarea({
    title,
    invalid,
    expanded: expandedProp,
    onExpandedChange,
    hideExpandButton = false,
    className,
    id,
    required,
    disabled,
    rows = 6,
    'aria-describedby': describedBy,
    'aria-invalid': ariaInvalid,
    ref,
    ...props
}: Props) {
    const t = useT('common');
    const [expandedState, setExpandedState] = useState(false);
    const expanded = expandedProp ?? expandedState;
    const setExpanded = (next: boolean) => {
        if (expandedProp === undefined) setExpandedState(next);
        onExpandedChange?.(next);
    };
    const bigRef = useRef<HTMLTextAreaElement>(null);
    const a11y = useFieldControl({ id, required, disabled, invalid, 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid });
    const heading = title || t('editor.defaultTitle');

    return (
        <div className={className}>
            <textarea ref={ref} rows={rows} {...a11y} {...props} className={textareaClasses()} />
            {!hideExpandButton && (
                <div className="mt-1.5 flex justify-end">
                    <Button
                        variant="ghost"
                        size="sm"
                        leadingIcon={<Maximize2 />}
                        onClick={() => setExpanded(true)}
                        disabled={a11y.disabled}
                        aria-label={title ? t('editor.expandNamed', { name: title }) : undefined}
                    >
                        {t('editor.expand')}
                    </Button>
                </div>
            )}

            <Modal
                open={expanded}
                onClose={() => setExpanded(false)}
                title={heading}
                size="xl"
                className="h-[calc(100dvh-2rem)] sm:h-[85vh]"
                initialFocusRef={bigRef}
                footer={
                    <Button leadingIcon={<Minimize2 />} onClick={() => setExpanded(false)}>
                        {t('editor.collapse')}
                    </Button>
                }
            >
                {/* Same value and handlers, its own element: no duplicate id. */}
                <textarea
                    ref={bigRef}
                    {...props}
                    aria-label={heading}
                    aria-invalid={a11y['aria-invalid']}
                    required={a11y.required}
                    className={cn(textareaClasses(), 'h-full')}
                />
            </Modal>
        </div>
    );
}

interface ExpandButtonProps {
    onClick: () => void;
    /** The field's label (translated). Screen readers hear "Buka layar penuh: Instruksi", so two buttons on one form differ. */
    title?: string;
    disabled?: boolean;
}

/**
 * The "Buka layar penuh" button for a Field's `labelAction`, next to the
 * label of an ExpandableTextarea that has `hideExpandButton`. Ghost, small,
 * with its padding pulled into the label row so the row keeps the 20px
 * height of a plain label (the 44px phone target overlaps the gaps around
 * it, not the text).
 */
export function ExpandButton({ onClick, title, disabled }: ExpandButtonProps) {
    const t = useT('common');
    return (
        <Button
            variant="ghost"
            size="sm"
            leadingIcon={<Maximize2 />}
            onClick={onClick}
            disabled={disabled}
            aria-label={title ? t('editor.expandNamed', { name: title }) : undefined}
            className="-my-3 -mr-3 self-center sm:-my-1.5"
        >
            {t('editor.expand')}
        </Button>
    );
}
