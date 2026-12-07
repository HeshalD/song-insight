import ballerina/http;

final http:Client mlService = check new (mlServiceUrl, timeout = mlTimeoutSeconds);
