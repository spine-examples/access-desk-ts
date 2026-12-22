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
import { Icon } from "../icon/icon.js";
import styles from "./page.module.css";

/** A page on the trail to the current one. */
interface Crumb {
  /** The name of the page. */
  readonly label: string;
  /** The address of the page, or none for the current page. */
  readonly to?: string;
}

/** The props of the head of a page. */
interface PageHeaderProps {
  /** The title of the page. */
  readonly title: string;
  /** The action the page offers at the other end of the title. */
  readonly action?: ReactNode;
  /** The pages on the trail to this one, this one last. */
  readonly trail?: readonly Crumb[];
}

/**
 * Draws the page's title, and the action the page offers at the other end of it.
 *
 * A page inside another one shows the trail of pages to it above its title.
 * Each page on the trail links to itself, the current one last and as plain
 * text.
 */
export function PageHeader({ title, action, trail = [] }: PageHeaderProps): ReactElement {
  return (
    <div className={styles.header}>
      <div className={styles.heading}>
        {trail.length === 0 ? null : (
          <nav aria-label="Breadcrumb">
            <ol className={styles.trail}>
              {trail.map((crumb, place) => (
                <li key={crumb.label} className={styles.crumb}>
                  {place === 0 ? null : (
                    <span aria-hidden="true" className={styles.separator}>
                      <Icon name="chevronRight" size={14} />
                    </span>
                  )}
                  {crumb.to === undefined ? (
                    <span aria-current="page">{crumb.label}</span>
                  ) : (
                    <Link to={crumb.to} className={styles.crumbLink}>
                      {crumb.label}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className={styles.title}>{title}</h1>
      </div>
      {action}
    </div>
  );
}
