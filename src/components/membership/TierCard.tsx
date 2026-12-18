import Link from 'next/link';
import styles from './TierCard.module.css';
import { appHref } from '@/lib/appUrl';
import TierArt, { type TierTheme } from './TierArt';
import themes from './TierArt.module.css';
import { formatPrice } from '@/lib/plan-eligibility';

interface TierCardProps {
  id: string;
  name: string;
  description: string;
  /** Cents. 0 when not offered. */
  pricePerMonth: number;
  pricePerYear?: number;
  /** e.g. "Mentee · Ages 18 to 29" */
  audienceLabel?: string | null;
  features: string[];
  isDefault?: boolean;
  theme?: TierTheme;
}

export default function TierCard({
  id,
  name,
  description,
  pricePerMonth,
  pricePerYear = 0,
  audienceLabel,
  features,
  isDefault,
  theme = 'flight',
}: TierCardProps) {
  return (
    <div className={`${styles.card} ${themes[theme]} ${isDefault ? styles.cardFeatured : ''}`}>
      {isDefault && <div className={styles.featuredBadge}>Most Popular</div>}
      <TierArt theme={theme} className={themes.art} />
      {audienceLabel && <div className={styles.audience}>{audienceLabel}</div>}
      <div className={styles.name}>{name}</div>
      {pricePerYear > 0 ? (
        <div className={styles.price}>
          {formatPrice(pricePerYear)}
          <span className={styles.period}>/year</span>
        </div>
      ) : (
        <div className={styles.price}>
          {pricePerMonth > 0 ? formatPrice(pricePerMonth) : 'Free'}
          {pricePerMonth > 0 && <span className={styles.period}>/month</span>}
        </div>
      )}
      {pricePerYear > 0 && (
        <div className={styles.alt}>
          {pricePerMonth > 0 ? `or ${formatPrice(pricePerMonth)}/month` : 'Annual only'}
        </div>
      )}
      {description && <p className={styles.description}>{description}</p>}
      {features.length > 0 && (
        <ul className={styles.features}>
          {features.map((f, i) => (
            <li key={i}>
              <span className={styles.check}>✓</span>
              {f}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.cta}>
        <Link
          href={appHref(`/register?tier=${id}`)}
          className={`${styles.btn} ${isDefault ? styles.btnFeatured : ''}`}
        >
          Get Started
        </Link>
      </div>
    </div>
  );
}
