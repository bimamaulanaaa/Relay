'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { buttonClasses, type ButtonSize, type ButtonVariant } from './styles';

interface FileButtonBaseProps {
    /** Receives the picked files. The input is cleared afterwards so the same file can be picked again. */
    onFiles: (files: FileList) => void;
    /** Must match what the backend accepts, and the copy must name the same types. */
    accept?: string;
    multiple?: boolean;
    disabled?: boolean;
    variant?: ButtonVariant;
    size?: ButtonSize;
    /** e.g. <Upload />, sized to 16px. Required when iconOnly. */
    leadingIcon?: ReactNode;
    className?: string;
}

/**
 * Visible text (`children`), or `iconOnly` with a required translated
 * `aria-label` (the paperclip in a chat composer). A nameless file button
 * doesn't compile.
 */
export type FileButtonProps = FileButtonBaseProps &
    (
        | { iconOnly?: false; children: ReactNode; 'aria-label'?: string }
        | { iconOnly: true; 'aria-label': string; leadingIcon: ReactNode; children?: never }
    );

/**
 * A button that opens the file picker. It renders a <label> around a
 * visually hidden <input type="file">, so it is keyboard and screen-reader
 * accessible, and focus shows on the label.
 */
export function FileButton({
    onFiles,
    accept,
    multiple,
    disabled = false,
    variant = 'secondary',
    size = 'md',
    leadingIcon,
    iconOnly = false,
    'aria-label': ariaLabel,
    className,
    children,
}: FileButtonProps) {
    return (
        <label
            title={iconOnly ? ariaLabel : undefined}
            className={cn(
                buttonClasses({ variant, size, iconOnly, disabled }),
                // Keyboard focus sits on the hidden input; show the ring on the label.
                'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
                !disabled && 'cursor-pointer',
                className,
            )}
        >
            <input
                type="file"
                className="sr-only"
                accept={accept}
                multiple={multiple}
                disabled={disabled}
                aria-label={ariaLabel}
                onChange={e => {
                    if (e.target.files && e.target.files.length > 0) onFiles(e.target.files);
                    e.target.value = '';
                }}
            />
            {leadingIcon}
            {!iconOnly && children}
        </label>
    );
}
