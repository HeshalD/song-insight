import ballerina/http;

final http:Client mlService = check new ("http://localhost:8000", timeout = 120);
