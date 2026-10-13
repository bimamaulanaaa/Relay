'use client';

import { createContext, useContext, useId, type AriaAttributes, type ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FieldContextValue {
    /** Undefined in group mode: each control in a group keeps its own id. */
    id: string | undefined;
    describedBy: string | undefined;
    invalid: boolean;
    required: boolean;
    disabled: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

export interface FieldProps {
    /** Visible label, 14/500, above the control. Sentence case, no colon, no asterisk. */
    label: ReactNode;
    /** Short help under the control. One sentence. */
    hint?: ReactNode;
    /** Error text. Show it after blur or submit, not while the user is still typing for the first time. */
    error?: ReactNode;
    /** Marks the control required (aria-required + native validation). No asterisk is drawn. */
    required?: boolean;
    disabled?: boolean;
    /** Muted text after the label, e.g. t('form.optional'). Mark whichever kind of field is rarer. */
    labelSuffix?: ReactNode;
    /** Small action on the label row, right-aligned (e.g. a "Lupa kata sandi" link). Not used in group mode. */
    labelAction?: ReactNode;
    /** Renders <fieldset>/<legend> for a group of checkboxes or a SegmentedControl instead of <label>. */
    group?: boolean;
    /** Force an id for the control (otherwise generated). */
    id?: string;
    className?: string;
    children: ReactNode;
}

/**
 * Label + control + hint + error, wired for screen readers. Input, Textarea,
 * and Select inside a Field pick up its id, aria-describedby, aria-invalid,
 * required and disabled through context.
 *
 *   <Field label={t('form.nameLabel')} hint={t('form.nameHint')} error={errors.name}>
 *       <Input value={name} onChange={e => setName(e.target.value)} />
 *   </Field>
 */
export function Field({
    label,
    hint,
    error,
    required = false,
    disabled = false,
    labelSuffix,
    labelAction,
    group = false,
    id: idProp,
    className,
    children,
}: FieldProps) {
    const auto = useId();
    const id = idProp ?? `field-${auto}`;
    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = error ? `${id}-error` : undefined;
    const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

    const labelText = (
        <>
            {label}
            {labelSuffix && <span className="ml-1 font-normal text-ink-soft">{labelSuffix}</span>}
        </>
    );

    const help = (
        <>
            {hint && (
                <p id={hintId} className="mt-1.5 text-sm text-ink-soft">
                    {hint}
                </p>
            )}
            {error && (
                <p id={errorId} className="mt-1.5 flex items-start gap-1.5 text-sm text-danger">
                    <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
                    <span>{error}</span>
                </p>
            )}
        </>
    );

    if (group) {
        // The <legend> must be the fieldset's first child to name the group.
        // The fieldset carries the description, so the controls don't repeat it.
        return (
            <FieldContext.Provider value={{ id: undefined, describedBy: undefined, invalid: !!error, required, disabled }}>
                <fieldset className={cn('min-w-0', className)} aria-describedby={describedBy} disabled={disabled}>
                    <legend className="mb-1.5 text-sm font-medium text-ink">{labelText}</legend>
                    {children}
                    {help}
                </fieldset>
            </FieldContext.Provider>
        );
    }

    const value: FieldContextValue = { id, describedBy, invalid: !!error, required, disabled };

    return (
        <FieldContext.Provider value={value}>
            <div className={cn('min-w-0', className)}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <label htmlFor={id} className="text-sm font-medium text-ink">
                        {labelText}
                    </label>
                    {labelAction}
                </div>
                {children}
                {help}
            </div>
        </FieldContext.Provider>
    );
}

interface ControlA11yProps {
    id?: string;
    'aria-describedby'?: string;
    'aria-invalid'?: AriaAttributes['aria-invalid'];
    required?: boolean;
    disabled?: boolean;
}

/**
 * Merges a control's own props with its surrounding Field. Use it in a custom
 * control so it behaves like Input inside a Field.
 */
export function useFieldControl(props: ControlA11yProps & { invalid?: boolean }) {
    const field = useContext(FieldContext);
    const describedBy = [field?.describedBy, props['aria-describedby']].filter(Boolean).join(' ') || undefined;
    const invalid = props['aria-invalid'] ?? (props.invalid || field?.invalid ? true : undefined);
    return {
        id: props.id ?? field?.id,
        'aria-describedby': describedBy,
        'aria-invalid': invalid,
        required: props.required ?? (field?.required || undefined),
        disabled: props.disabled ?? (field?.disabled || undefined),
    };
}
