import ballerina/http;
import ballerina/log;

listener http:Listener httpDefaultListener = http:getDefaultListener();

service /songs on httpDefaultListener {
    resource function post analyze(http:Request request) returns SongResult|http:UnsupportedMediaType|http:PayloadTooLarge|http:BadRequest|http:BadGateway|http:ServiceUnavailable {
        string contentType = request.getContentType();
        if !contentType.startsWith("multipart/form-data") {
            return <http:UnsupportedMediaType>{
                body: {message: "Send the audio as multipart/form-data with a 'file' field."}
            };
        }

        string|http:HeaderNotFoundError lengthHeader = request.getHeader("content-length");
        if lengthHeader is string {
            int|error size = int:fromString(lengthHeader);
            if size is int && size > maxUploadBytes {
                return <http:PayloadTooLarge>{
                    body: {message: "File is larger than 8 MB."}
                };
            }
        }

        http:Response|error mlResult = mlService->forward("/analyze/", request);
        if mlResult is error {
            log:printError("Analysis service unreachable", 'error = mlResult);
            return <http:ServiceUnavailable>{
                body: {message: "The analysis service is unavailable. Try again later."}
            };
        }

        if mlResult.statusCode >= 400 && mlResult.statusCode < 500 {
            log:printWarn("Analysis service rejected the file", status = mlResult.statusCode);
            return <http:BadRequest>{
                body: {message: "The analysis service rejected the file. Check the format and size."}
            };
        }

        if mlResult.statusCode != 200 {
            log:printError("Analysis service failed", status = mlResult.statusCode);
            return <http:BadGateway>{
                body: {message: "The analysis service failed to process the file."}
            };
        }

        json|error payload = mlResult.getJsonPayload();
        if payload is error {
            log:printError("Analysis response was not JSON", 'error = payload);
            return <http:BadGateway>{
                body: {message: "The analysis service returned an unreadable response."}
            };
        }

        SongInsight|error result = payload.cloneWithType();
        if result is error {
            log:printError("Analysis response had an unexpected shape", 'error = result);
            return <http:BadGateway>{
                body: {message: "The analysis service returned an unexpected response."}
            };
        }

        return toSongResult(result);
    }
}