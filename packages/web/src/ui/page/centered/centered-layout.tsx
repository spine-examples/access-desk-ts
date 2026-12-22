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
import { BrandMark } from "../../icon/brand-mark.js";
import styles from "./centered-layout.module.css";

/** The props of the layout of a page outside the frame of a member's pages. */
interface CenteredLayoutProps {
  /** The title of the page. */
  readonly title: string;
  /** The line under the title. */
  readonly lead?: string | undefined;
  /** The content of the page. */
  readonly children?: ReactNode;
}

/**
 * Lays a page out as a card in the middle of the screen, under the name of the application.
 *
 * The page stands outside the frame of a member's pages, as signing in does.
 */
export function CenteredLayout({ title, lead, children }: CenteredLayoutProps): ReactElement {
  return (
    <div className={styles.page}>
      <main className={styles.card}>
        <div className={styles.brand}>
          <BrandMark size={36} />
          Access Desk
        </div>
        <div>
          <h1 className={styles.title}>{title}</h1>
          {lead === undefined ? null : <p className={styles.lead}>{lead}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}

/** The props of a small line of text under the content of the page. */
interface CenteredNoteProps {
  /** The words of the line. */
  readonly children: ReactNode;
}

/** Draws a small line of text under the content of the page. */
export function CenteredNote({ children }: CenteredNoteProps): ReactElement {
  return <p className={styles.small}>{children}</p>;
}
