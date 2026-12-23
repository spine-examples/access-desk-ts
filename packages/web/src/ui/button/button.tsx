/*
 * Copyright 2026 CodeMatters, Lda.
 *
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file
 * except in compliance with the License. You may obtain a copy of the License at
 *
 * https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific language governing permissions
 * and limitations under the License.
 */

import type { ComponentProps, ReactElement } from "react";
import { Link, type LinkProps } from "react-router";
import { Classes } from "../classes.js";
import { Icon, type IconName } from "../icon/icon.js";
import styles from "./button.module.css";

/**
 * The look of a button.
 *
 * `filled` is the main action of a place, `outlined` a second one, `text` a
 * quiet one, `danger` one that undoes or takes something away, and `round` a
 * button that shows only a picture.
 */
type ButtonLook = "filled" | "outlined" | "text" | "danger" | "round";

/** The look of a button, and the picture before its label. */
interface ButtonAppearance {
  /** The look of the button. */
  readonly look?: ButtonLook;
  /** The picture before the label. */
  readonly icon?: IconName;
}

/** The props of a button that does something on the page. */
interface ButtonProps extends ButtonAppearance, ComponentProps<"button"> {
  /** Whether what the button started is still on its way. */
  readonly busy?: boolean;
}

/** The props of a link to another page that looks like a button. */
interface ButtonLinkProps extends ButtonAppearance, LinkProps {}

/**
 * Draws a button that does something on the page.
 *
 * A busy button cannot be pressed, and a spinner before its label shows
 * that what it started is still on its way.
 */
export function Button({
  look = "outlined",
  icon,
  busy = false,
  className,
  children,
  type = "button",
  disabled,
  ...rest
}: ButtonProps): ReactElement {
  return (
    <button
      type={type}
      disabled={busy || disabled}
      aria-busy={busy || undefined}
      className={Classes.join(styles.button, styles[look], busy && styles.busy, className)}
      {...rest}
    >
      {busy ? (
        <span aria-hidden="true" className={styles.spinner} />
      ) : icon === undefined ? null : (
        <Icon name={icon} />
      )}
      {children}
    </button>
  );
}

/** Draws a link to another page that looks like a button. */
export function ButtonLink({
  look = "outlined",
  icon,
  className,
  children,
  ...rest
}: ButtonLinkProps): ReactElement {
  return (
    <Link className={Classes.join(styles.button, styles[look], className)} {...rest}>
      {icon === undefined ? null : <Icon name={icon} />}
      {children}
    </Link>
  );
}
