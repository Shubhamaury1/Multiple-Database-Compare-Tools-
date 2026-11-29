CREATE TABLE `employees` (`id` int NOT NULL, `name` varchar(100) NOT NULL, `email` varchar(100) DEFAULT NULL, `department` varchar(80), PRIMARY KEY (`id`));
INSERT INTO `employees` (`id`,`name`,`email`,`department`) VALUES (1,'Alice','alice@example.com','IT'),(2,'Bob','bobby@example.com','HR');
CREATE TABLE `leave_requests` (`id` int NOT NULL, `employee_id` int, PRIMARY KEY (`id`));
