import { Link } from 'react-router-dom';
import styles from './LecturerCard.module.scss';

// one lecturer in the search results; the whole card is a link to the lecturer's page
export default function LecturerCard({ lecturer }) {
  return (
    <li>
      <Link to={`/student/lecturers/${lecturer.id}`} className={styles.card}>
        {lecturer.title && <span className={styles.title}>{lecturer.title}</span>}
        <span className={styles.name}>
          {lecturer.firstName} {lecturer.lastName}
        </span>
        {lecturer.department && <span className={styles.department}>{lecturer.department}</span>}
      </Link>
    </li>
  );
}
