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

import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { Classes } from "../classes.js";
import { InsideLinkContext } from "../status/inside-link-context.js";
import styles from "./list.module.css";

/** The props of a short list of things. */
interface ListProps {
  /** Whether the names of the things are in plain type. */
  readonly plain?: boolean;
  /** The things, each drawn as a list item. */
  readonly children: ReactNode;
}

/**
 * Draws a short list of things, each on a line of its own with a state beside it.
 *
 * The names of the things are in plain type if asked.
 */
export function List({ plain = false, children }: ListProps): ReactElement {
  return <ul className={Classes.join(styles.items, plain && styles.plain)}>{children}</ul>;
}

/** The props of one thing of a list. */
interface ListItemProps {
  /** The name of the thing. */
  readonly title: string;
  /** The words after the name, such as its kind. */
  readonly suffix?: string | undefined;
  /** The detail under the name. */
  readonly detail?: string | undefined;
  /** The state at the end of the line. */
  readonly aside?: ReactNode;
  /** The measure at the end of the line, such as the time left with its bar. */
  readonly meter?: ReactNode;
  /** The path of the page of the thing. */
  readonly to: string;
}

/**
 * Draws one thing: its name with a detail under it, and its state at the end of the line.
 *
 * A measure, such as the time left with its bar, takes the same width at
 * the end of every line, so the measures of a list line up. The whole line
 * leads to the page of the thing.
 */
export function ListItem({ title, suffix, detail, aside, meter, to }: ListItemProps): ReactElement {
  return (
    <li className={styles.item}>
      <Link to={to} className={styles.link}>
        <InsideLinkContext value={true}>
          <span className={styles.main}>
            <span className={styles.title}>{title}</span>
            {suffix === undefined ? null : `, ${suffix}`}
            {detail === undefined ? null : <span className={styles.detail}>{detail}</span>}
          </span>
          {aside}
          {meter === undefined ? null : <span className={styles.meter}>{meter}</span>}
        </InsideLinkContext>
      </Link>
    </li>
  );
}
