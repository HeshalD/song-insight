import ballerina/http;

listener http:Listener httpDefaultListener = http:getDefaultListener();

service /songs on httpDefaultListener {
        resource function post analyze(http:Request request) returns SongInsight|error {
        do {
            http:Response mlResponse = check mlService->forward("/analyze/", request);
            json payload = check mlResponse.getJsonPayload();
            SongInsight result = check payload.cloneWithType();
            return result;
        } on fail error err {
            return error("unhandled error", err);
        }
    }

}
