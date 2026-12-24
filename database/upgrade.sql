USE classio;
CREATE TABLE centers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(240) NOT NULL,
  city VARCHAR(240) NOT NULL,
  address VARCHAR(240) NOT NULL,
  phone VARCHAR(240) NOT NULL,
  email VARCHAR(240) NOT NULL,
  logo MEDIUMTEXT,
  state VARCHAR(240) NOT NULL
) ENGINE=InnoDB;
INSERT INTO centers(name,city,address,phone,email,state) SELECT 'Centre initial','','','','','Actif' WHERE EXISTS(SELECT 1 FROM users);
ALTER TABLE users MODIFY role ENUM('student','teacher','director','receptionist','super_admin') NOT NULL,
 ADD centerId INT UNSIGNED, ADD state VARCHAR(32) NOT NULL DEFAULT 'Actif', ADD details JSON,
 ADD FOREIGN KEY(centerId) REFERENCES centers(id);
UPDATE users SET centerId=(SELECT MIN(id) FROM centers);
CREATE TABLE parents (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  name VARCHAR(240) NOT NULL,
  phone VARCHAR(240) NOT NULL,
  email VARCHAR(240) NOT NULL,
  address VARCHAR(240)
) ENGINE=InnoDB;
CREATE TABLE kin (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  studentId INT UNSIGNED NOT NULL,
  FOREIGN KEY(studentId) REFERENCES users(id),
  parentId INT UNSIGNED NOT NULL,
  FOREIGN KEY(parentId) REFERENCES parents(id),
  relation VARCHAR(240) NOT NULL,
  UNIQUE(centerId,studentId,parentId)
) ENGINE=InnoDB;
CREATE TABLE languages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  name VARCHAR(240) NOT NULL,
  UNIQUE(centerId,name)
) ENGINE=InnoDB;
CREATE TABLE levels (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  name VARCHAR(240) NOT NULL,
  languageId INT UNSIGNED NOT NULL,
  FOREIGN KEY(languageId) REFERENCES languages(id),
  UNIQUE(centerId,languageId,name)
) ENGINE=InnoDB;
CREATE TABLE subjects (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  teacherId INT UNSIGNED NOT NULL,
  FOREIGN KEY(teacherId) REFERENCES users(id),
  languageId INT UNSIGNED NOT NULL,
  FOREIGN KEY(languageId) REFERENCES languages(id),
  UNIQUE(centerId,teacherId,languageId)
) ENGINE=InnoDB;
CREATE TABLE slots (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  teacherId INT UNSIGNED NOT NULL,
  FOREIGN KEY(teacherId) REFERENCES users(id),
  weekday VARCHAR(240) NOT NULL,
  starts VARCHAR(240) NOT NULL,
  ends VARCHAR(240) NOT NULL
) ENGINE=InnoDB;
CREATE TABLE courses (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  name VARCHAR(240) NOT NULL,
  levelId INT UNSIGNED NOT NULL,
  FOREIGN KEY(levelId) REFERENCES levels(id),
  mode VARCHAR(240) NOT NULL,
  hours DECIMAL(10,2) NOT NULL,
  duration VARCHAR(240) NOT NULL,
  description TEXT,
  program TEXT,
  state VARCHAR(240) NOT NULL
) ENGINE=InnoDB;
CREATE TABLE cohorts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  name VARCHAR(240) NOT NULL,
  courseId INT UNSIGNED NOT NULL,
  FOREIGN KEY(courseId) REFERENCES courses(id),
  capacity INT UNSIGNED NOT NULL,
  firstDay DATE NOT NULL,
  lastDay DATE NOT NULL,
  state VARCHAR(240) NOT NULL,
  UNIQUE(centerId,name)
) ENGINE=InnoDB;
CREATE TABLE assignments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  cohortId INT UNSIGNED NOT NULL,
  FOREIGN KEY(cohortId) REFERENCES cohorts(id),
  teacherId INT UNSIGNED NOT NULL,
  FOREIGN KEY(teacherId) REFERENCES users(id),
  UNIQUE(centerId,cohortId,teacherId)
) ENGINE=InnoDB;
CREATE TABLE rooms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  name VARCHAR(240) NOT NULL,
  capacity INT UNSIGNED NOT NULL,
  equipment VARCHAR(240),
  state VARCHAR(240) NOT NULL,
  UNIQUE(centerId,name)
) ENGINE=InnoDB;
CREATE TABLE enrollments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  studentId INT UNSIGNED NOT NULL,
  FOREIGN KEY(studentId) REFERENCES users(id),
  courseId INT UNSIGNED NOT NULL,
  FOREIGN KEY(courseId) REFERENCES courses(id),
  cohortId INT UNSIGNED,
  FOREIGN KEY(cohortId) REFERENCES cohorts(id),
  preference VARCHAR(240),
  state VARCHAR(240) NOT NULL,
  registered DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE lessons (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  cohortId INT UNSIGNED NOT NULL,
  FOREIGN KEY(cohortId) REFERENCES cohorts(id),
  teacherId INT UNSIGNED NOT NULL,
  FOREIGN KEY(teacherId) REFERENCES users(id),
  dayDate DATE NOT NULL,
  starts VARCHAR(240) NOT NULL,
  ends VARCHAR(240) NOT NULL,
  mode VARCHAR(240) NOT NULL,
  roomId INT UNSIGNED,
  FOREIGN KEY(roomId) REFERENCES rooms(id),
  state VARCHAR(240) NOT NULL,
  reminded TINYINT DEFAULT 0
) ENGINE=InnoDB;
CREATE TABLE attendance (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  lessonId INT UNSIGNED NOT NULL,
  FOREIGN KEY(lessonId) REFERENCES lessons(id),
  studentId INT UNSIGNED NOT NULL,
  FOREIGN KEY(studentId) REFERENCES users(id),
  state VARCHAR(240) NOT NULL,
  note TEXT,
  proof MEDIUMTEXT,
  UNIQUE(centerId,lessonId,studentId)
) ENGINE=InnoDB;
CREATE TABLE exams (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  name VARCHAR(240) NOT NULL,
  cohortId INT UNSIGNED NOT NULL,
  FOREIGN KEY(cohortId) REFERENCES cohorts(id),
  dayDate DATE NOT NULL,
  kind VARCHAR(240) NOT NULL,
  scale DECIMAL(10,2) NOT NULL,
  weight DECIMAL(10,2) NOT NULL,
  description TEXT,
  questions TEXT
) ENGINE=InnoDB;
CREATE TABLE results (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  examId INT UNSIGNED NOT NULL,
  FOREIGN KEY(examId) REFERENCES exams(id),
  studentId INT UNSIGNED NOT NULL,
  FOREIGN KEY(studentId) REFERENCES users(id),
  score DECIMAL(10,2) NOT NULL,
  note TEXT,
  state VARCHAR(240) NOT NULL,
  UNIQUE(centerId,examId,studentId)
) ENGINE=InnoDB;
CREATE TABLE records (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  centerId INT UNSIGNED NOT NULL,
  FOREIGN KEY(centerId) REFERENCES centers(id),
  studentId INT UNSIGNED NOT NULL,
  FOREIGN KEY(studentId) REFERENCES users(id),
  name VARCHAR(240) NOT NULL,
  attachment MEDIUMTEXT NOT NULL
) ENGINE=InnoDB;
ALTER TABLE folders ADD cohortId INT UNSIGNED, ADD FOREIGN KEY(cohortId) REFERENCES cohorts(id);
ALTER TABLE documents ADD cohortId INT UNSIGNED, ADD FOREIGN KEY(cohortId) REFERENCES cohorts(id);
ALTER TABLE meetings ADD cohortId INT UNSIGNED, ADD lessonId INT UNSIGNED, ADD FOREIGN KEY(cohortId) REFERENCES cohorts(id), ADD FOREIGN KEY(lessonId) REFERENCES lessons(id);
UPDATE meetings SET status='ended' WHERE status='live';
RENAME TABLE subscriptions TO legacySubscriptions;
CREATE VIEW members AS SELECT e.studentId,a.teacherId,e.cohortId FROM enrollments e
 JOIN assignments a ON a.cohortId=e.cohortId JOIN cohorts g ON g.id=e.cohortId
 JOIN users t ON t.id=a.teacherId JOIN users s ON s.id=e.studentId
 WHERE e.state='Acceptée' AND g.state='Actif' AND s.state='Actif' AND t.state='Actif';
CREATE VIEW subscriptions AS SELECT studentId,teacherId,MIN(cohortId) AS id,_utf8mb4'active' COLLATE utf8mb4_unicode_ci AS status,MIN(s.createdAt) AS createdAt,MIN(s.createdAt) AS respondedAt FROM members m JOIN users s ON s.id=m.studentId GROUP BY studentId,teacherId;
