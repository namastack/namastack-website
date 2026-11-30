import clsx from 'clsx';
import styles from './styles.module.css';

const results = [
  {version: '1.11.1', mode: 'Direct completion', recordsPerSecond: 7283},
  {version: '2.0.0', mode: 'Direct completion', recordsPerSecond: 26584},
  {version: '2.0.0', mode: 'Completion batching', recordsPerSecond: 66755},
];

const maxRate = Math.max(...results.map(({recordsPerSecond}) => recordsPerSecond));
const formatRate = new Intl.NumberFormat('en-US');

export default function OutboxThroughputChart() {
  return (
    <figure className={styles.chart}>
      <figcaption className={styles.caption}>Processed records per second</figcaption>
      <ul className={styles.results} role="list">
        {results.map(({version, mode, recordsPerSecond}) => (
          <li
            className={clsx(styles.row, recordsPerSecond === maxRate && styles.highlight)}
            key={`${version}-${mode}`}>
            <span className={styles.version}>{version}</span>
            <span className={styles.mode}>{mode}</span>
            <strong className={styles.rate}>{formatRate.format(recordsPerSecond)}</strong>
            <span className={styles.track} aria-hidden="true">
              <span
                className={styles.bar}
                style={{width: `${(recordsPerSecond / maxRate) * 100}%`}}
              />
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
