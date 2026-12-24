CREATE DATABASE IF NOT EXISTS classio CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE classio;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(190) NOT NULL,
  passwordHash VARCHAR(100) NOT NULL,
  fullName VARCHAR(100) NOT NULL,
  role ENUM('student','teacher') NOT NULL,
  avatarMime VARCHAR(50) NULL,
  avatarData MEDIUMBLOB NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uqUsersEmail (email),
  KEY idxUsersRole (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS studentProfiles (
  userId INT UNSIGNED NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (userId),
  CONSTRAINT fkStudentProfilesUser FOREIGN KEY (userId) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teacherProfiles (
  userId INT UNSIGNED NOT NULL,
  specialty VARCHAR(100) NOT NULL,
  bio TEXT NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (userId),
  KEY idxTeacherProfilesSpecialty (specialty),
  CONSTRAINT fkTeacherProfilesUser FOREIGN KEY (userId) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subscriptions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  studentId INT UNSIGNED NOT NULL,
  teacherId INT UNSIGNED NOT NULL,
  status ENUM('pending','active','rejected') NOT NULL DEFAULT 'pending',
  respondedAt DATETIME NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uqSubscriptionsPair (studentId, teacherId),
  KEY idxSubscriptionsTeacher (teacherId, status),
  CONSTRAINT fkSubscriptionsStudent FOREIGN KEY (studentId) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fkSubscriptionsTeacher FOREIGN KEY (teacherId) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  studentId INT UNSIGNED NOT NULL,
  teacherId INT UNSIGNED NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  comment VARCHAR(1000) NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uqReviewsPair (studentId, teacherId),
  KEY idxReviewsTeacher (teacherId),
  CONSTRAINT chkReviewsRating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fkReviewsStudent FOREIGN KEY (studentId) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fkReviewsTeacher FOREIGN KEY (teacherId) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meetings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  teacherId INT UNSIGNED NOT NULL,
  title VARCHAR(150) NOT NULL,
  description VARCHAR(1000) NULL,
  code VARCHAR(12) NOT NULL,
  status ENUM('scheduled','live','ended') NOT NULL DEFAULT 'scheduled',
  startedAt DATETIME NULL,
  endedAt DATETIME NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uqMeetingsCode (code),
  KEY idxMeetingsTeacherStatus (teacherId, status),
  CONSTRAINT fkMeetingsTeacher FOREIGN KEY (teacherId) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meetingParticipants (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  meetingId INT UNSIGNED NOT NULL,
  userId INT UNSIGNED NOT NULL,
  joinedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  leftAt DATETIME NULL,
  PRIMARY KEY (id),
  KEY idxMeetingParticipantsMeeting (meetingId, userId),
  KEY idxMeetingParticipantsUser (userId),
  CONSTRAINT fkMeetingParticipantsMeeting FOREIGN KEY (meetingId) REFERENCES meetings (id) ON DELETE CASCADE,
  CONSTRAINT fkMeetingParticipantsUser FOREIGN KEY (userId) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS conversations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  studentId INT UNSIGNED NOT NULL,
  teacherId INT UNSIGNED NOT NULL,
  lastMessageAt DATETIME NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uqConversationsPair (studentId, teacherId),
  KEY idxConversationsTeacher (teacherId),
  CONSTRAINT fkConversationsStudent FOREIGN KEY (studentId) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fkConversationsTeacher FOREIGN KEY (teacherId) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS messages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversationId INT UNSIGNED NOT NULL,
  senderId INT UNSIGNED NOT NULL,
  body TEXT NULL,
  readAt DATETIME NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idxMessagesConversation (conversationId, id),
  KEY idxMessagesUnread (conversationId, senderId, readAt),
  CONSTRAINT fkMessagesConversation FOREIGN KEY (conversationId) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT fkMessagesSender FOREIGN KEY (senderId) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS messageAttachments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  messageId INT UNSIGNED NOT NULL,
  originalName VARCHAR(255) NOT NULL,
  mimeType VARCHAR(100) NOT NULL,
  sizeBytes BIGINT UNSIGNED NOT NULL,
  data LONGBLOB NOT NULL,
  kind ENUM('image','audio','file') NOT NULL DEFAULT 'file',
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idxMessageAttachmentsMessage (messageId),
  CONSTRAINT fkMessageAttachmentsMessage FOREIGN KEY (messageId) REFERENCES messages (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS folders (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  teacherId INT UNSIGNED NOT NULL,
  parentId INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idxFoldersTeacherParent (teacherId, parentId),
  KEY idxFoldersParent (parentId),
  CONSTRAINT fkFoldersTeacher FOREIGN KEY (teacherId) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fkFoldersParent FOREIGN KEY (parentId) REFERENCES folders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS documents (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  teacherId INT UNSIGNED NOT NULL,
  folderId INT UNSIGNED NULL,
  originalName VARCHAR(255) NOT NULL,
  mimeType VARCHAR(100) NOT NULL,
  sizeBytes BIGINT UNSIGNED NOT NULL,
  data LONGBLOB NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idxDocumentsTeacherFolder (teacherId, folderId),
  KEY idxDocumentsFolder (folderId),
  CONSTRAINT fkDocumentsTeacher FOREIGN KEY (teacherId) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fkDocumentsFolder FOREIGN KEY (folderId) REFERENCES folders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  userId INT UNSIGNED NOT NULL,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(150) NOT NULL,
  body VARCHAR(500) NULL,
  link VARCHAR(255) NULL,
  isRead TINYINT(1) NOT NULL DEFAULT 0,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idxNotificationsUser (userId, isRead, id),
  CONSTRAINT fkNotificationsUser FOREIGN KEY (userId) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
