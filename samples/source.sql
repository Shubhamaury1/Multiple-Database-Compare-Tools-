CREATE TABLE `employees` (`id` int NOT NULL, `name` varchar(100) NOT NULL, `email` varchar(255) DEFAULT NULL, PRIMARY KEY (`id`));
INSERT INTO `employees` (`id`,`name`,`email`) VALUES (1,'Alice','alice@example.com'),(2,'Bob','bob@example.com');
CREATE TABLE `leave_requests` (`id` int NOT NULL, `employee_id` int, `status` varchar(40), PRIMARY KEY (`id`));
INSERT INTO `leave_requests` (`id`,`employee_id`,`status`) VALUES (10,1,'Pending');
